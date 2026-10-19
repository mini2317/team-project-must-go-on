import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {onCall} from 'firebase-functions/v2/https';
import {handleWorkspace} from './workspace.mjs';

initializeApp();
export const workspace=onCall({region:'asia-northeast3',maxInstances:3,minInstances:0,memory:'256MiB',timeoutSeconds:30},request=>handleWorkspace(request,getFirestore()));
