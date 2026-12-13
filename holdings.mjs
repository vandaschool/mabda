// Allocate oldest purchases first. Voided conversions are excluded from the history.
export function holdings(orders,rate){
 const lots=[]
 let head=0,realized=0
 for(const o of orders.slice().reverse()){
  if(o.status==='cancelled'||o.kind==='bar')continue
  if(o.kind==='buy'){
   lots.push({mg:o.weight,cost:o.cost,created:o.created})
   continue
  }
  let remaining=o.weight,allocated=0
  while(remaining>0){
   const lot=lots[head]
   const take=Math.min(remaining,lot.mg)
   const cost=Math.round(lot.cost*take/lot.mg)
   lot.mg-=take
   lot.cost-=cost
   remaining-=take
   allocated+=cost
   if(!lot.mg)head++
  }
  if(o.kind==='sell')realized+=-o.cost-allocated
 }
 const mg=lots.reduce((s,l)=>s+l.mg,0)
 const basis=lots.reduce((s,l)=>s+l.cost,0)
 const value=Math.round(mg*rate/1000)
 return {basis,value,profit:value-basis,realized,average:mg?Math.round(basis*1000/mg):0,since:lots[head]?.created}
}
