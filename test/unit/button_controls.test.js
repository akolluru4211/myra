const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const out={};
new Function('exports','require',ts.transpileModule(fs.readFileSync('src/components/ui/Button.tsx','utf8'),{fileName:'Button.tsx',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(out,id=>{
 if(id==='react')return React;
 if(id==='react/jsx-runtime')return require(id);
 if(id==='next/link')return ({children,...props})=>React.createElement('a',props,children);
 throw Error(id);
});
test('shared action links only navigate when enabled; loading links expose their state',()=>{
 const render=props=>renderToStaticMarkup(React.createElement(out.Button,{href:'/learn',...props},'Open course'));
 assert.match(render({}),/href="\/learn"/);
 for(const props of [{disabled:true},{isLoading:true}]){const html=render(props);assert(!html.includes('href='));assert.match(html,/aria-disabled="true"/);assert(html.includes('Open course'));}
 assert.match(render({isLoading:true}),/aria-busy="true"/);
});
test('loading form actions remain disabled and retain their accessible label',()=>{
 const html=renderToStaticMarkup(React.createElement(out.Button,{type:'submit',isLoading:true},'Save profile'));
 assert.match(html,/type="submit"/);assert.match(html,/disabled=""/);assert.match(html,/aria-busy="true"/);assert(html.includes('Save profile'));
});
