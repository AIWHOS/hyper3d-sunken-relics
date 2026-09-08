// Optional WebMCP controls share the very same actions as the visible buttons.
export function registerRelicTools(relic) {
  const context=document.modelContext;
  if(!context?.registerTool)return {supported:false};
  const lifecycle=new AbortController();
  const empty={type:'object',properties:{},additionalProperties:false};
  const validateEmpty=input=>{if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length)throw new TypeError('Expected an empty object');};
  const tools=[
    {name:'get_relic_state',title:'查看遗迹状态',description:'Read imported relic loading, visibility and camera proximity.',inputSchema:empty,
      annotations:{readOnlyHint:true,untrustedContentHint:false},execute(input){validateEmpty(input);return relic.getState();}},
    {name:'visit_relic',title:'前往海底藏品',description:'Move to one Rodin asset and reveal imported assets, matching the destination buttons.',
      inputSchema:{type:'object',properties:{id:{type:'string',enum:['gate','stele','wreck','chest']}},required:['id'],additionalProperties:false},
      annotations:{readOnlyHint:false,untrustedContentHint:false},async execute(input){
        if(!input||Array.isArray(input)||!['gate','stele','wreck','chest'].includes(input.id)||Object.keys(input).some(key=>key!=='id'))throw new TypeError('Expected one known asset id');
        return relic.visit(input.id);}},
    {name:'set_relic_visibility',title:'切换遗迹对比',description:'Show or hide the imported model, matching the comparison button. Does not remove ocean geometry.',
      inputSchema:{type:'object',properties:{visible:{type:'boolean'}},required:['visible'],additionalProperties:false},
      annotations:{readOnlyHint:false,untrustedContentHint:false},async execute(input){
        if(!input||Array.isArray(input)||typeof input.visible!=='boolean'||Object.keys(input).some(k=>k!=='visible'))throw new TypeError('Expected only a boolean visible');
        if(!['ready','partial'].includes(relic.state))throw new Error('No relic is available');return relic.setVisible(input.visible);}},
  ];
  for(const tool of tools){try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(error=>console.warn('WebMCP registration unavailable:',error));}catch(error){console.warn('WebMCP registration unavailable:',error);}}
  window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
  if(import.meta.hot)import.meta.hot.dispose(()=>lifecycle.abort());
  return {supported:true};
}
