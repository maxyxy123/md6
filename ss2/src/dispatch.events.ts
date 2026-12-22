export type Order={id:string;customer:string;driver:string|null;status:'WAITING'|'ASSIGNED'|'DELIVERING'|'BLOCKED'|'DONE'};
export const Events={snapshot:'dispatch:snapshot',assign:'dispatch:assign',status:'driver:status',availability:'driver:availability',order:'order:updated',presence:'driver:presence',error:'dispatch:error'} as const;
