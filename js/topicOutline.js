const bullet=/^\s*[-*•‣▪◦]+\s*/;
const marker=/^(\d+(?:\.\d+)*[.)]?|[A-Za-z][.)]|\(?[IVXLCDMivxlcdm]+\)?[.)])\s+/;
export function parseTopicOutline(source=''){
 const lines=String(source).replace(/\r/g,'').split('\n').filter(x=>x.trim());
 const roots=[],stack=[];
 for(const raw of lines){
  const indent=(raw.match(/^\s*/)?.[0]||'').replace(/\t/g,'    ').length;
  let text=raw.trim().replace(bullet,'');
  const m=text.match(marker);if(m)text=text.slice(m[0].length).trim();if(!text)continue;
  let depth=Math.floor(indent/2);
  if(m){const token=m[1];if(/^\d+(\.\d+)+/.test(token))depth=token.split('.').length-1;else if(/^[A-Z][.)]$/.test(token))depth=1;else if(/^[a-z][.)]$/.test(token))depth=2;else depth=0;}
  depth=Math.min(depth,8);while(stack.length&&stack.at(-1).depth>=depth)stack.pop();
  const node={name:text,depth,completed:false,children:[]};if(stack.length)stack.at(-1).node.children.push(node);else roots.push(node);stack.push({depth,node});
 }
 return roots;
}
