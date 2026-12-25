export class SlidingWindowLimiter {
  private counters = new Map<string,{start:number;prev:number;curr:number}>();
  private readonly windowMs=60_000;
  private readonly limit=100;
  isAllowed(key:string,now:number):boolean {
    const start=Math.floor(now/this.windowMs)*this.windowMs;
    const c=this.counters.get(key) ?? {start,prev:0,curr:0};
    // 1. Rotate, discard expired windows.
    if(start>c.start){ c.prev=start-c.start===this.windowMs?c.curr:0; c.curr=0;c.start=start; }
    this.counters.set(key,c);
    // 2. Remaining fraction.
    const weight=1-(now-start)/this.windowMs;
    // 3. Estimated count.
    const estimated=c.curr+c.prev*weight;
    // 4. Include incoming request.
    if(estimated+1>this.limit)return false;
    // 5. Increment only accepted requests.
    c.curr++;return true;
  }
}
