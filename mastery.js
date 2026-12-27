// Birim her kahraman için sabit. İstatistikler hiçbir savaş değerine girmez.
const titles={
  solar:'Kesintisiz lazer',titan:'İsabetli iniş',vega:'Kanca zinciri',
  volta:'Tek zincirde hedef',vortex:'İsabet anında hız',pulse:'Seri atış',
  esik:'Tekillikle yakalanan',hukum:'Tek kalkanda emilen'
};
export function title(id,value){
  const unit=id==='solar'?' sn':id==='vortex'?' m/sn':id==='hukum'?' hasar':'';
  return titles[id]+' · '+(value?value.toLocaleString('tr-TR',{maximumFractionDigits:1})+unit:'—');
}
export function createRun(){
  let count=0,last=-Infinity,target=null,high=0;
  const targets=new Set();
  return {
    get best(){return Math.round(high*10)/10;},
    reset(){targets.clear();last=-Infinity;target=null;count=0;},
    event(id,key,t,victim,amount=1){
      switch(id){
        case 'solar':
          if(key!=='F')return;
          count=(t-last<.12&&target===victim?count:0)+amount;break;
        case 'titan':
          if(key!=='X'&&key!=='land')return;
          if(t-last<.25)return;
          count++;break;
        case 'vega':
          if(key!=='hook')return;
          count=(t-last<4?count:0)+1;break;
        case 'pulse':
          if(key!=='F'||t-last<.04)return;
          count=(t-last<.38?count:0)+1;break;
        case 'vortex':
          if(key!=='F'&&key!=='V')return;
          count=amount;break;
        case 'hukum':
          if(key!=='ward')return;
          count+=amount;break;
        case 'volta':case 'esik':
          if(key!=='B')return;
          targets.add(victim);count=targets.size;break;
        default:return;
      }
      target=victim;last=t;high=Math.max(high,count);
    }
  };
}
