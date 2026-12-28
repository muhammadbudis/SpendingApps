import { DurableObject } from 'cloudflare:workers';
import { handleReceipt, recordReceipt, readReceipt } from './receipt-core.mjs';

export default {
  fetch(request,env) {
    return handleReceipt(request,env,(a,b)=>crypto.subtle.timingSafeEqual(a,b));
  },
};
export class Receipt extends DurableObject {
  async record(data) {
    return this.ctx.blockConcurrencyWhile(()=>recordReceipt(this.ctx.storage,data));
  }
  async readReceipt() {
    return readReceipt(this.ctx.storage);
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
