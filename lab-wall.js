// Dört sütunlu cephede yalnız gerçekten temas eden hücreler yük taşıyabilir.
// Üstten ve alttan kopuk bir pervaz tüm duvarı askıda tutmaz.
export function wallConnections(panel,support){
  const {left,right,head,sill}=panel.mount;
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
