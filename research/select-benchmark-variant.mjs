import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const baseline='91e4cd54fc980ed36f1334177aac89c5f4104392';
const final='81b13aaa697bf068c65403262aedc7c245e19834';
const lazy='c846fc72c57307d39c593bb2260e4ee15c5c0f2a';
const incremental='1be852f3a2a23d110cf6ac49e9a5f281de32e3ec';
const path='src/app/map/services/esri-services/esri-map.service.ts';
const route='src/app/app.routes.ts';
const get=(ref,p)=>execFileSync('git',['show',ref+':'+p],{encoding:'utf8',maxBuffer:10*1024*1024});
const replace=(s,donor,from,to)=>{
  const a=s.indexOf(from), z=s.indexOf(to,a+from.length);
  const x=donor.indexOf(from), y=donor.indexOf(to,x+from.length);
  if(Math.min(a,z,x,y)<0) throw Error('Missing source boundary: '+from);
  return s.slice(0,a)+donor.slice(x,y)+s.slice(z);
};
const name=process.argv[2];
const original=get(baseline,path), optimized=get(final,path);
let source=original;
switch(name){
  case 'baseline': case 'baseline-repeat': case 'gzip': case 'parallel': break;
  case 'lazy': source=get(lazy,path); break;
  case 'incremental':
    source=get(incremental,path);
    source=replace(source,original,'  private createMap(', '  private setMapView(');
    source=replace(source,original,'  private switchBasemap(', '  private getWmsOverrideInterceptor(');
    source=source.replace("import {Basemap as BasemapDefinition} from '../../../shared/interfaces/basemap.interface';\n",'');
    if(source.includes('createBasemapLayer')||source.includes('BasemapDefinition')) throw Error('Lazy change leaked into incremental variant');
    break;
  case 'lifecycle':
    source=replace(original,optimized,'  public deInit()', '  public setViewPadding(');
    source=replace(source,optimized,'  private attachMapViewListeners()', '  private updateLoadingState(');
    source=source.replace('  private readonly isEditModeActive = signal(false);','  private readonly isEditModeActive = signal(false);\n  private viewLifetime: AbortController | undefined;');
    break;
  case 'all': source=optimized; break;
  default: throw Error('Unknown variant '+name);
}
writeFileSync(path,source);
writeFileSync(route,get(name==='parallel'||name==='all'?final:baseline,route));
console.log('GB3_VARIANT '+name);
