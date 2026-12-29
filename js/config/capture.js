// Production and ordinary previews never enable Capture. By default, only
// a dedicated fixture server injecting this marker at an exact HTTP loopback origin does.
// A future HTTPS staging artifact needs its own build-time exact origin,
// isolated Firebase-disabled config and verified native origin/relationship.
import * as cloud from '../services/cloud.js';
import { demo } from './demo.js';
import { captureGate } from '../features/capture-protocol.js';
// DEFAULT OFF. Set only in a separate explicitly authorized static stage artifact.
export const captureStageOrigin = '';
export function captureLocalEnabled(){
  return typeof document!=='undefined'&&typeof location!=='undefined'&&captureGate({
    origin:location.origin,marker:document.querySelector('meta[name="ragad-capture-test"]')?.content,configuredOrigin:captureStageOrigin,cloudEnabled:cloud.enabled(),isDemo:demo
  });
}
