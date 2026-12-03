const MARK=/^(?:(\d+(?:\.\d+)*)(?:[.)]|\s+-)|([IVXLCDM]+)[.)]|([A-Z])[.)]|([a-z])[.)])\s+/;
const BULLET=/^([-*•+])\s+/;
const clean=s=>s.replace(/\*\*(.*?)\*\*/g,'$1').replace(/__(.*?)__/g,'$1').replace(/`([^`]+)`/g,'$1').trim();
export function parseTopicOutline(source=''){
 const lines=String(source).replace(/\r/g,'').split('\n');
 const rows=[]; let blank=true;
 for(let raw of lines){
  if(!raw.trim()){blank=true;continue}
  const indent=(raw.match(/^\s*/)?.[0]||'').replace(/\t/g,'    ').length;
  let text=raw.trim(), kind='paragraph', marker=null;
  const md=text.match(/^(#{1,6})\s+(.*)$/); if(md){kind='heading';marker={depth:md[1].length-1};text=md[2]}
  else {
   const b=text.match(BULLET);if(b){kind='bullet';marker={depth:Math.floor(indent/2)+1};text=text.slice(b[0].length)}
   else {const m=text.match(MARK);if(m){const token=m[1]||m[2]||m[3]||m[4];kind=m[1]&&m[1].includes('.')?'numbered-child':indent>0?'numbered-child':'heading';marker={token,depth:kind==='numbered-child'?1:0};text=text.slice(m[0].length)}}
  }
  const bold=/^\*\*.+\*\*$/.test(text);text=clean(text);if(!text)continue;
  if(kind==='paragraph'&&bold)kind='heading';
  else if(kind==='paragraph'&&indent===0&&(!rows.length||blank||rows.some(r=>r.kind==='heading')))kind='heading';
  let depth=marker?.depth??Math.floor(indent/2);
  if(kind==='bullet')depth=marker.depth;
  if(kind==='paragraph')depth=rows.length?Math.max(1,Math.floor(indent/2)+1):0;
  rows.push({text,kind,depth,indent,numbering:marker?.token||'',bold,italic:false,underline:false});blank=false;
 }
 const roots=[],stack=[];for(let i=0;i<rows.length;i++){const row=rows[i];let depth=row.kind==='heading'?0:row.kind==='numbered-child'?1:Math.max(1,Math.floor(row.indent/2)+1);if(row.kind==='paragraph'&&row.indent===0)depth=0;while(stack.length&&stack.at(-1).depth>=depth)stack.pop();const node={...row,depth,children:[]};if(stack.length)stack.at(-1).node.children.push(node);else roots.push(node);stack.push({depth,node});}
 return roots;
}
