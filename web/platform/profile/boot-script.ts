import { HOME_ORDER } from "./home-order";

/**
 * Runs before the first paint so a personal look and start page never flash.
 * It also stays on window.__plumari: ProfileRuntime calls it again when settings change.
 */
export const bootScript = `(function(){
var D=${JSON.stringify(HOME_ORDER)};
function g(k){try{return JSON.parse(localStorage.getItem("plumari:"+k))||{}}catch(e){return{}}}
window.__plumari=function(){
var e=document.documentElement,l=g("look"),h=g("home"),t=l.theme;
try{if(!t)t=localStorage.getItem("plumari:theme")}catch(x){}
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
function s(n,v){if(v)e.setAttribute(n,v);else e.removeAttribute(n)}
s("data-theme",t);
s("data-accent",l.accent&&l.accent!=="plumari"?l.accent:"");
s("data-contrast",l.contrast==="more"?"more":"");
s("data-motion",l.motion==="less"?"less":"");
s("data-hero",h.hero==="compact"?"compact":"");
s("data-home-hidden",Array.isArray(h.hidden)?h.hidden.join(" "):"");
var o=Array.isArray(h.order)?h.order:[];
D.forEach(function(k){if(o.length&&o.indexOf(k)>=0)e.style.setProperty("--home-"+k,o.indexOf(k));else e.style.removeProperty("--home-"+k)});
};
try{window.__plumari()}catch(e){}
})()`;
