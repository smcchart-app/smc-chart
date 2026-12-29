(function(){
  var header=document.querySelector('.nav');
  var tog=document.querySelector('.navtog');
  var links=document.getElementById('navlinks');
  var closeBtn=document.querySelector('.navclose');
  var scrim=document.querySelector('.nav-scrim');
  if(!header||!tog||!links) return;
  function setOpen(open){
    header.classList.toggle('open',open);
    document.body.classList.toggle('nav-open',open);
    if(scrim) scrim.classList.toggle('show',open);
    tog.setAttribute('aria-expanded',open?'true':'false');
    links.setAttribute('aria-hidden',open?'false':'true');
    if(open){ (closeBtn||links.querySelector('a')).focus(); }
  }
  tog.addEventListener('click',function(){ setOpen(!header.classList.contains('open')); });
  if(closeBtn) closeBtn.addEventListener('click',function(){ setOpen(false); tog.focus(); });
  if(scrim) scrim.addEventListener('click',function(){ setOpen(false); tog.focus(); });
  links.addEventListener('click',function(e){ if(e.target.tagName==='A') setOpen(false); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&header.classList.contains('open')){ setOpen(false); tog.focus(); } });
})();
