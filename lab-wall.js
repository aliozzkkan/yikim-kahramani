// Dört sütunlu cephede yalnız gerçekten temas eden hücreler yük taşıyabilir.
// Üstten ve alttan kopuk bir pervaz tüm duvarı askıda tutmaz.
export function wallConnections(panel,support){
  const {left,right,head,sill}=panel.mount;
  if(panel.cut?.open)return cutConnections(panel,support);
  const cols=panel.st.cols,rows=panel.st.rows.length,grid=Array(cols*rows);
  for(const cell of panel.items)if(cell.alive)grid[cell.r*cols+cell.c]=cell;
  const seen=new Uint8Array(grid.length),links=new Set(),loose=[];
  let base=0,top=0,west=0,east=0;
  const bears=member=>member&&support[member.id];
  for(let i=0;i<grid.length;i++){
    if(!grid[i]||seen[i])continue;
    const group=[i];
    seen[i]=1;
    let l=false,r=false,b=false,t=false;
    function visit(k){
      if(grid[k]&&!seen[k]){seen[k]=1;group.push(k);}
    }
    for(const k of group){
      const cell=grid[k];
      if(!cell.c)l=true;else visit(k-1);
      if(cell.c===cols-1)r=true;else visit(k+1);
      if(!cell.r)b=true;else visit(k-cols);
      if(cell.r===rows-1)t=true;else visit(k+cols);
    }
    const onLeft=l&&bears(left),onRight=r&&bears(right);
    const onHead=t&&bears(head),onSill=b&&bears(sill);
    // Dolgu duvarının ağırlığını alt kiriş taşır. Sadece üst bağlantısı
    // olan parçalar arasında ancak bir kolona da tutunan lento kalabilir.
    const grounded=panel.story===0&&b&&(onLeft||onRight||onHead);
    const lintel=onHead&&(onLeft||onRight)&&group.every(k=>grid[k].r===rows-1);
    if(!onSill&&!grounded&&!lintel){
      for(const k of group)loose.push(grid[k]);
      continue;
    }
    if(onLeft)links.add(left);
    if(onRight)links.add(right);
    if(onHead)links.add(head);
    if(onSill)links.add(sill);
    for(const k of group){
      const {c,r}=grid[k];
      if(!r)base++;
      if(r===rows-1)top++;
      if(!c)west++;
      if(c===cols-1)east++;
    }
  }
  // Blender doğraması tek modül. İki yana uzanan üst ve alt
  // bağlantı kalmamışsa kırılmış cephede bağımsız bir çerçeve tutma.
  return {links:[...links],loose,trim:!!(west&&east&&base>=2&&top>=2)};
}

// Bir pencere modülünün içinde kesilmiş iki parça aynı hücreye denk
// gelebilir. Bu durumda özgün modülün değil her parçanın temasını ölç.
function cutConnections(panel,support){
  const {left,right,sill,head}=panel.mount;
  const links=new Set(),fragments=[];
  const bears=member=>member&&support[member.id];
  let rim=0;
  for(const group of panel.cut.groups){
    const sides=group.reduce((m,c)=>m|c.sides,0);
    const l=(sides&1)&&bears(left),r=(sides&2)&&bears(right);
    const b=(sides&4)&&bears(sill),t=(sides&8)&&bears(head);
    const ground=!panel.story&&(sides&4)&&(l||r||t);
    const lintel=t&&(l||r)&&group.every(c=>c.owner.r===panel.st.rows.length-1);
    if(!b&&!ground&&!lintel){fragments.push(group);continue;}
    rim|=sides;
    if(l)links.add(left);
    if(r)links.add(right);
    if(t)links.add(head);
    if(b)links.add(sill);
  }
  return {links:[...links],loose:[],fragments,trim:rim===15};
}
