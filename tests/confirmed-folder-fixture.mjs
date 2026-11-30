import {execFileSync} from 'node:child_process';
import {setProjectFolder} from '../public/tmgo-document-runner.mjs';
export async function confirmedFolder(path,origin,project){
 execFileSync('git',['init','-q'],{cwd:path});
 return setProjectFolder({dir:path,origin,project,path});
}
