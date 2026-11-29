import {registerProcessor,setState} from './engine';
// Test C: one source module adds a processor without editing equipment or primitive processors.
registerProcessor('extension.label',{validate:()=>null,commit:j=>setState(j.target,'marked',true)});
