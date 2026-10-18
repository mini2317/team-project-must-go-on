"""분리된 로컬 의미 판별 실험. 그래프·브라우저 저장소를 수정하지 않는다."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import time
import urllib.error
import urllib.request

OPTIONS = ("addresses", "partial", "unrelated", "uncertain")
MODEL_ID = "sshalimov04/open-jev-base"
REVISION = "bf071a696e3a6ea486bfc16c22cedbfb9c3ee207"


def validate_answer(answer, official=False):
    if not isinstance(answer, dict) or answer.get("type") != "choice":
        raise ValueError("choice 응답이 아닙니다.")
    probs = answer.get("probabilities")
    if not isinstance(probs, dict) or set(probs) != set(OPTIONS):
        raise ValueError("응답 선택지가 요청과 다릅니다.")
    if any(type(p) not in (int, float) or not math.isfinite(p) or not 0 <= p <= 1 for p in probs.values()):
        raise ValueError("유효하지 않은 확률입니다.")
    if abs(sum(probs.values()) - 1) > .005 or answer.get("choice") not in probs:
        raise ValueError("응답 분포가 유효하지 않습니다.")
    if probs[answer["choice"]] < max(probs.values()) - 1e-6:
        raise ValueError("선택과 최대 확률이 다릅니다.")
    confidence = answer.get("confidence")
    if official and (type(confidence) not in (int, float) or not math.isfinite(confidence) or not 0 <= confidence <= 1):
        raise ValueError("공식 응답의 confidence가 유효하지 않습니다.")
    return {"type": "choice", "choice": answer["choice"], "probabilities": probs, "confidence": confidence}


def validate_input(data):
    if not isinstance(data, dict) or data.get("schema") != 1 or not isinstance(data.get("rows"), list) or not 1 <= len(data["rows"]) <= 100:
        raise ValueError("지원하지 않는 평가 입력입니다.")
    seen = set()
    for row in data["rows"]:
        if not isinstance(row.get("id"), str) or row["id"] in seen or row.get("expected") not in OPTIONS:
            raise ValueError("사례 ID 또는 기대 라벨이 잘못됐습니다.")
        seen.add(row["id"])
        request = row["request"]
        if request.get("model") != "jev-1.13.0":
            raise ValueError("평가용 Jev 버전이 다릅니다.")
        question = request["questions"]["review"]
        if set(request["questions"]) != {"review"} or question["type"] != "choice" or set(question["criteria"]) != set(OPTIONS):
            raise ValueError("지원하지 않는 판별 요청입니다.")
        if not isinstance(request["state"], str) or len(request["state"]) > 16000:
            raise ValueError("부분 그래프 입력이 너무 큽니다.")
        if not isinstance(question["instructions"], str) or len(question["instructions"]) > 4000:
            raise ValueError("판별 지시가 유효하지 않습니다.")
        if any(not isinstance(v, str) or len(v) > 1000 for v in question["criteria"].values()):
            raise ValueError("선택지 설명이 유효하지 않습니다.")
    return data


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def typesafe(request, key):
    if not key:
        raise ValueError("TYPESAFE_API_KEY가 없습니다. 공식 Jev는 호출하지 않았습니다.")
    body = json.dumps(request, ensure_ascii=False, allow_nan=False).encode()
    req = urllib.request.Request("https://api.typesafe.ai/v1/systemone", data=body,
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=45) as response:
            result = json.load(response)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"TypeSafe HTTP {exc.code}; 자동 재시도 없이 중단했습니다.") from None
    except (urllib.error.URLError, TimeoutError):
        raise RuntimeError("TypeSafe 연결 실패/시간 초과; 자동 재시도 없이 중단했습니다.") from None
    answer = validate_answer(result["answers"]["review"], official=True)
    if not isinstance(result.get("model"), str) or not result["model"]:
        raise ValueError("실행 모델 버전이 없습니다.")
    return {"answer": answer, "model": result["model"], "usage": result.get("usage")}


def load_openjev(snapshot):
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer
    meta = json.loads(Path(snapshot).read_text())
    if meta.get("id") != MODEL_ID or meta.get("revision") != REVISION:
        raise ValueError("기존에 확보한 Open-Jev revision과 다릅니다.")
    path = str(Path(meta["path"]) / "student")
    tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
    model = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=True,
        trust_remote_code=False, use_safetensors=True, attn_implementation="sdpa")
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    torch.set_num_threads(4)
    model.to(device).eval()

    def predict(request):
        question = request["questions"]["review"]
        options = [f"{chr(65+i)}) {key}: {desc}" for i, (key, desc) in enumerate(question["criteria"].items())]
        pairs = [f"choice | Q: {question['instructions']} | option: {option} | options: " + " | ".join(options) for option in options]
        enc = tokenizer(pairs, [request["state"]] * len(pairs), padding=True, truncation=False, return_tensors="pt")
        tokens = int(enc["attention_mask"].sum(-1).max())
        if tokens > 512:
            raise ValueError(f"Open-Jev 입력 {tokens} tokens > 512. 원문을 자르지 않고 중단했습니다.")
        start = time.perf_counter()
        with torch.inference_mode():
            scores = model(**{k: v.to(device) for k, v in enc.items()}).logits.float().flatten().sigmoid().cpu()
        if len(scores) != len(OPTIONS) or not torch.isfinite(scores).all() or scores.sum() <= 0:
            raise ValueError("유효하지 않은 로컬 점수입니다.")
        probs = (scores / scores.sum()).tolist()
        labels = list(question["criteria"])
        answer = validate_answer({"type": "choice", "choice": labels[max(range(len(probs)), key=probs.__getitem__)],
                                  "probabilities": dict(zip(labels, probs)), "confidence": None})
        # shortcut: 정규화한 sigmoid는 보정 확률이 아니다. 독립 라벨 확보 후 별도 보정한다.
        return {"answer": answer, "model": MODEL_ID, "revision": REVISION, "tokens": tokens,
                "device": device, "forward_seconds": time.perf_counter() - start, "calibrated": False}
    return predict


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend", choices=["openjev", "typesafe"], required=True)
    parser.add_argument("--input", default="output/jev-session/requests.json")
    parser.add_argument("--output", required=True)
    parser.add_argument("--snapshot", default="output/model-study/openjev-snapshot.json")
    args = parser.parse_args()
    raw = Path(args.input).read_bytes()
    data = validate_input(json.loads(raw))
    target = Path(args.output)
    if target.exists():
        raise ValueError("기존 평가 파일을 덮어쓰지 않습니다. 다른 --output 경로를 지정하세요.")
    if args.backend == "typesafe" and not os.environ.get("TYPESAFE_API_KEY"):
        raise ValueError("TYPESAFE_API_KEY가 없습니다. 공식 Jev는 호출하지 않았습니다.")
    start = time.perf_counter()
    predict = load_openjev(args.snapshot) if args.backend == "openjev" else lambda req: typesafe(req, os.environ["TYPESAFE_API_KEY"])
    target.parent.mkdir(parents=True, exist_ok=True)
    counts = {key: {other: 0 for other in OPTIONS} for key in OPTIONS}
    correct = 0
    with target.open("x", encoding="utf-8") as out:
        def emit(value):
            out.write(json.dumps(value, ensure_ascii=False, allow_nan=False) + "\n")
            out.flush()
        emit({"event": "metadata", "backend": args.backend, "input_sha256": hashlib.sha256(raw).hexdigest(),
              "source": data.get("source"), "load_seconds": time.perf_counter() - start, "review_only": True, "applies_to_graph": False})
        for row in data["rows"]:
            start = time.perf_counter()
            try:
                result = predict(row["request"])
            except Exception as exc:
                emit({"event": "error", "id": row["id"], "error_type": type(exc).__name__})
                raise
            choice = result["answer"]["choice"]
            counts[row["expected"]][choice] += 1
            correct += choice == row["expected"]
            emit({"event": "result", "id": row["id"], "expected": row["expected"], "result": result,
                  "seconds": time.perf_counter() - start})
        summary = {"event": "summary", "n": len(data["rows"]), "correct": correct,
                   "confusion": counts, "independent_review": False, "trained": False}
        emit(summary)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, RuntimeError) as error:
        raise SystemExit(str(error)) from None
