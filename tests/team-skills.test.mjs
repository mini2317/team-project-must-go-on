import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {setupManifest,setupUpdate} from '../functions/mcp-work.mjs';
import {hash} from '../functions/workspace-common.mjs';





test('a new skill protocol invalidates a previously applied catalog without changing the team selection',()=>{
 const project={aiTeamPackages:['docx']},manifest=setupManifest(project),legacy=hash(JSON.stringify({setup:manifest.setup,packages:manifest.packages})).slice(0,16);
 const own={aiSetupApplied:{p:{version:legacy,packages:['docx'],refs:{docx:manifest.packages[0].ref},setupHash:hash(JSON.stringify(manifest.setup))}}};
 assert.notEqual(manifest.version,legacy);assert.equal(setupUpdate(project,own,'p').applied,false);
});
