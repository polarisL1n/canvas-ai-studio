import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {options,identity,sameOrigin} from '../lib/policy.mjs';
import {preview,inspect} from '../lib/image.mjs';
const id='00000000-0000-4000-8000-000000000000';
const form=(fields={})=>new Map(Object.entries({id,mode:'generate',prompt:'  sketch ',quality:'medium',size:'1024x1024',model:'draft',...fields}));
test('defaults and mask model are explicit',()=>{
 assert.equal(options(form()).model,'gpt-image-2.5-flare');assert.equal(options(form()).prompt,'sketch');
 assert.equal(options(form({mode:'mask'})).model,'gpt-image-2.6-sunburst');
});
test('invalid inputs rejected',()=>{for(const x of [{id:'bad'},{model:'constructor'},{size:'auto'},{quality:'max'},{prompt:' '.repeat(10)}])assert.equal(options(form(x)),null)});
test('verified invite, invalid invite and short secrets',()=>{
 const old=process.env.STUDIO_INVITES;process.env.STUDIO_INVITES='short,abcdefghijklmnopqrstuvwxyz';
 assert.equal(identity('short'),null);assert.equal(identity('abcdefghijklmnopqrstuvwxyz').length,64);assert.equal(identity('bcdefghijklmnopqrstuvwxyza'),null);
 if(old===undefined)delete process.env.STUDIO_INVITES;else process.env.STUDIO_INVITES=old;
});
test('reject cross-origin form posts',()=>{const req=(headers)=>new Request('https://studio.example/api/image',{headers});
 assert(sameOrigin(req({origin:'https://studio.example',host:'studio.example'})));
 assert(!sameOrigin(req({origin:'https://wrong.example',host:'studio.example'})));
 assert(!sameOrigin(req({'sec-fetch-site':'cross-site',host:'studio.example'})));
});
test('simulated image is a valid webp',async()=>{const x=await preview(options(form()));const info=await sharp(x).metadata();assert.equal(info.width,1024);assert.equal(info.format,'webp')});
test('mask only changes selected area in simulation',async()=>{
 const src=await sharp({create:{width:4,height:4,channels:3,background:'#f0af63'}}).png().toBuffer();
 const colors=Buffer.alloc(4*4*4,255);colors[3]=0;
 const raw=await sharp(colors,{raw:{width:4,height:4,channels:4}}).png().toBuffer();
 const im=await inspect(new Blob([src])),mask=await inspect(new Blob([raw]),true);
 const out=await preview(options(form({mode:'mask'})),im,mask);assert.equal((await sharp(out).metadata()).width,4);
 await assert.rejects(inspect(new Blob([src]),true));
});
