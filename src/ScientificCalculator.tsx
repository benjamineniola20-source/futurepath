import { useState } from "react";
import { Calculator as CalculatorIcon, RotateCcw, History, Delete, ChevronDown } from "lucide-react";

type Token = { kind:"number"|"op"|"name"|"left"|"right"; value:string };
const FUNCTIONS = new Set(["sin","cos","tan","asin","acos","atan","sqrt","ln","log","abs","exp","fact"]);
function tokenize(input:string):Token[] {
 const s=input.replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/π/g,"pi").replace(/√/g,"sqrt");
 const out:Token[]=[]; let i=0;
 while(i<s.length){
  if(/\s/.test(s[i])){i++;continue;}
  const rest=s.slice(i), num=rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
  if(num){out.push({kind:"number",value:num[0]});i+=num[0].length;continue;}
  const name=rest.match(/^[a-z]+/i);
  if(name){const v=name[0].toLowerCase();if(v!=="pi"&&v!=="e"&&!FUNCTIONS.has(v))throw Error("Unknown function: "+v);out.push({kind:"name",value:v});i+=name[0].length;continue;}
  const ch=s[i++];
  if("+-*/^!".includes(ch))out.push({kind:"op",value:ch});
  else if(ch==="(")out.push({kind:"left",value:ch});
  else if(ch===")")out.push({kind:"right",value:ch});
  else throw Error("Unsupported character: "+ch);
 }
 // Implicit multiplication: 2pi, 3(4), (2)(3), 2sin(30).
 const expanded:Token[]=[];
 for(let j=0;j<out.length;j++){const a=out[j],b=out[j+1];expanded.push(a);if(b&&((a.kind==="number"||a.kind==="right"||(a.kind==="name"&&(a.value==="pi"||a.value==="e")))&&(b.kind==="left"||(b.kind==="name")||(b.kind==="number"))))expanded.push({kind:"op",value:"*"});}
 return expanded;
}
function evaluate(expression:string,degree:boolean):number {
 const tokens=tokenize(expression);let pos=0;
 const angle=(v:number)=>degree?v*Math.PI/180:v;
 const unangle=(v:number)=>degree?v*180/Math.PI:v;
 const factorial=(n:number)=>{if(!Number.isInteger(n)||n<0||n>170)throw Error("Factorial needs a whole number from 0 to 170");let r=1;for(let i=2;i<=n;i++)r*=i;return r;};
 const primary=():number=>{
  const t=tokens[pos++];if(!t)throw Error("Incomplete expression");
  if(t.kind==="op"&&(t.value==="+"||t.value==="-"))return (t.value==="-"?-1:1)*primary();
  if(t.kind==="number")return Number(t.value);
  if(t.kind==="left"){const v=add();if(tokens[pos]?.kind!=="right")throw Error("Missing closing bracket");pos++;return v;}
  if(t.kind==="name"){
   if(t.value==="pi")return Math.PI;if(t.value==="e")return Math.E;
   const v=primary();let r=0;
   switch(t.value){case "sin":r=Math.sin(angle(v));break;case "cos":r=Math.cos(angle(v));break;case "tan":r=Math.tan(angle(v));break;case "asin":r=unangle(Math.asin(v));break;case "acos":r=unangle(Math.acos(v));break;case "atan":r=unangle(Math.atan(v));break;case "sqrt":r=Math.sqrt(v);break;case "ln":r=Math.log(v);break;case "log":r=Math.log10(v);break;case "abs":r=Math.abs(v);break;case "exp":r=Math.exp(v);break;case "fact":r=factorial(v);break;default:throw Error("Unknown function");}
   if(!Number.isFinite(r))throw Error("Math domain error");return r;
  }
  throw Error("Invalid expression");
 };
 const power=():number=>{let v=primary();if(tokens[pos]?.value==="!"){pos++;v=factorial(v);}if(tokens[pos]?.value==="^"){pos++;v=Math.pow(v,power());}return v;};
 const mul=():number=>{let v=power();while(tokens[pos]&&["*","/"].includes(tokens[pos].value)){const op=tokens[pos++].value,b=power();v=op==="*"?v*b:v/b;}return v;};
 const add=():number=>{let v=mul();while(tokens[pos]&&["+","-"].includes(tokens[pos].value)){const op=tokens[pos++].value,b=mul();v=op==="+"?v+b:v-b;}return v;};
 const result=add();if(pos!==tokens.length)throw Error("Check the expression");if(!Number.isFinite(result))throw Error("Result is outside the calculator range");return result;
}
const fmt=(n:number)=>Number(n.toPrecision(12)).toLocaleString("en-US",{maximumFractionDigits:10,useGrouping:false});
export default function ScientificCalculator(){
 const [expression,setExpression]=useState(""),[result,setResult]=useState("0"),[angle,setAngle]=useState<"DEG"|"RAD">("DEG"),[history,setHistory]=useState<{expression:string;result:string}[]>([]),[showHistory,setShowHistory]=useState(false),[showScientific,setShowScientific]=useState(false),[error,setError]=useState("");
 const insert=(v:string)=>{setExpression(s=>s+v);setError("");};
 const run=()=>{try{const n=evaluate(expression,angle==="DEG");const r=fmt(n);setResult(r);setHistory(h=>[{expression,result:r},...h].slice(0,20));setError("");}catch(e){setError(e instanceof Error?e.message:"Invalid calculation");}};
 const keys=["AC","(",")","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",".","⌫","="];
 const scientificKeys=["sin(","cos(","tan(","asin(","acos(","atan(","√(","x²","1/(","log(","ln(","π","e","^","!"];
 return <section className="fp-page fp-scientific-calculator">
  <header className="fp-scientific-head"><span><CalculatorIcon size={23}/></span><div><small>STUDY TOOLS · WORKS OFFLINE</small><h1>Scientific calculator</h1><p>Advanced calculations, right on your device.</p></div></header>
  <div className="fp-scientific-layout">
   <div className="fp-scientific-main">
    <div className="fp-scientific-screen"><div className="fp-scientific-screen-top"><span>Expression</span><button onClick={()=>setAngle(a=>a==="DEG"?"RAD":"DEG")}>{angle}<ChevronDown size={14}/></button></div><div className="fp-scientific-expression">{expression||"Enter a calculation"}</div><div className="fp-scientific-result-label">RESULT</div><output aria-live="polite">{result}</output>{error&&<p role="alert">{error}</p>}</div>
    <div className="fp-scientific-modebar"><button type="button" className={showScientific?"active":""} onClick={()=>setShowScientific(v=>!v)}> {showScientific?"Hide":"Scientific"} functions</button><span>Standard layout · {angle}</span></div>{showScientific&&<div className="fp-scientific-extra-keys">{scientificKeys.map(k=><button type="button" key={k} onClick={()=>insert(k==="x²"?"^2":k==="1/("?"1/(":k)}>{k}</button>)}</div>}<div className="fp-scientific-keypad">{keys.map((k,i)=><button type="button" key={k+"-"+i} className={k==="="? "equals":k==="AC"||k==="⌫"?"utility":/[+−×÷]/.test(k)||k==="("||k===")"?"operator":""} onClick={()=>k==="="?run():k==="AC"?(setExpression(""),setResult("0"),setError("")):k==="⌫"?(setExpression(s=>s.slice(0,-1)),setError("")):insert(k)}>{k==="⌫"?<Delete size={18}/>:k}</button>)}</div>
    <div className="fp-scientific-hints"><span>sin, cos, tan use {angle.toLowerCase()} mode</span><span>Use ^ for powers · ! for factorial</span></div>
   </div>
   <aside className="fp-scientific-history"><div><b><History size={17}/> Recent calculations</b><button onClick={()=>setShowHistory(v=>!v)}>{showHistory?"Hide":"Show"}</button></div>{showHistory&&<>{history.map((h,i)=><button key={i} onClick={()=>{setExpression(h.expression);setResult(h.result);setError("");}}><span>{h.expression}</span><strong>{h.result}</strong></button>)}{!history.length&&<p>Your calculations will appear here.</p>}<button className="fp-scientific-clear" onClick={()=>setHistory([])}><RotateCcw size={14}/> Clear history</button></>}</aside>
  </div>
  <p className="fp-scientific-offline"><span/> Offline ready · Calculations are processed locally and do not require an internet connection.</p>
 </section>;
}
