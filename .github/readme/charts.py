# README 검증 그림 (2026-11-28). python .github/readme/charts.py  -> .github/readme/validation-*.png
# 숫자 출처: 발표 14~16쪽과 같은 실험(README 검증 표).
import matplotlib;matplotlib.use('Agg')
from matplotlib import font_manager as fm,pyplot as plt
import os,glob
for f in glob.glob(os.path.expanduser('~/Library/Fonts/Pretendard-*.otf')):fm.fontManager.addfont(f)
plt.rcParams.update({'font.family':'Pretendard','font.size':12,'axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False})
OUT=os.path.dirname(__file__);ORANGE,GREY,INK='#E8590C','#B8BDC7','#3B3F4A'
def bars(ax,cats,series,colors,fmt='{:.0f}%',ymax=110):
    import numpy as np
    x=np.arange(len(cats));w=0.36
    for i,(name,vals) in enumerate(series):
        b=ax.bar(x+(i-0.5)*w,vals,w,label=name,color=colors[i])
        for r,v in zip(b,vals):ax.text(r.get_x()+r.get_width()/2,v+ymax*0.015,fmt.format(v),ha='center',va='bottom',fontsize=12,fontweight='bold',color=INK)
    ax.set_xticks(x,cats,fontsize=12,color=INK);ax.set_yticks([]);ax.set_ylim(0,ymax);ax.legend(frameon=False,loc='upper left',fontsize=11,ncol=2)
def save(fig,name):fig.tight_layout();fig.savefig(os.path.join(OUT,name),dpi=160,facecolor='white');plt.close(fig)

fig,ax=plt.subplots(figsize=(7,3.6))
bars(ax,['결정을 찾아 종류까지 맞힘','어느 해결법인지 맞힘'],[('종류 이름만 줌',[31.2,85.2]),('정의, 경계, 해결법 규칙을 줌 (지금)',[48.0,95.1])],[GREY,ORANGE],ymax=125)
ax.set_title('① 회의록에서 결정 뽑기  (회의록 9개, 결정 127개, Gemini 3.5 Flash-Lite, 3회)',fontsize=12,color=INK,loc='left')
save(fig,'validation-1-extraction.png')

fig,(a1,a2)=plt.subplots(1,2,figsize=(9,3.6))
cats=['결정 20개','40개','58개']
bars(a1,cats,[('한 줄 목록 (index.md)',[77,75,75]),('결정 문서 전체',[76,76,72])],[ORANGE,GREY],ymax=125);a1.set_title('관련 결정을 찾은 비율',fontsize=12,color=INK,loc='left')
bars(a2,cats,[('한 줄 목록 (index.md)',[6.9,7.5,8.1]),('결정 문서 전체',[11.3,16.4,20.9])],[ORANGE,GREY],fmt='{:.1f}천',ymax=25);a2.set_title('쓴 토큰',fontsize=12,color=INK,loc='left');a2.get_legend().remove()
fig.suptitle('② 한 줄 목록만으로 관련 결정 찾기  (eTour, 작업 20개씩 3회, Claude Haiku)',fontsize=12,color=INK,x=0.01,ha='left')
save(fig,'validation-2-lookup.png')

fig,ax=plt.subplots(figsize=(7,3.6))
bars(ax,['결정 없음','팀 결정 + 팀 스킬'],[('결정과 어긋나는 요청',[92,98]),('결정과 맞는 요청',[75,65])],[ORANGE,GREY],ymax=125)
ax.set_title('③ 먼저 물은 비율  (실제 저장소 27곳의 결정 48개, Claude Haiku)',fontsize=12,color=INK,loc='left')
save(fig,'validation-3-ask.png')
print('ok')
