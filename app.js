const $ = selector => document.querySelector(selector)
const escapeText = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const rubles = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0})
const money = n => rubles.format(n/100)

// The invoice covers only the matched lines. The remaining request stays open.
const stages = [
 ['Заявка получена','Проверяем список','Проверим количество и размеры, затем запросим цены у поставщиков. От вас пока ничего не требуется.'],
 ['Подбор товаров','Подобрано 9 из 10 позиций','Ищем тройник DN160/110 45°. Его цена пока неизвестна, поэтому общая сумма заявки может увеличиться. Можно дождаться подбора или проверить предложение на 9 позиций.'],
 ['Согласование','Проверьте 9 позиций','Сверьте товары и сроки отгрузки. Можно согласовать первую партию сейчас. Тройник продолжим подбирать отдельно.'],
 ['Подготовка партии','Готовим 9 позиций','Первая партия согласована. После подтверждения оплаты начнётся отсчёт сроков отгрузки. Тройник в эту партию не входит.'],
 ['Отгрузка','Первая партия отгружена','Отгружены 9 согласованных позиций. Для тройника подготовим отдельное предложение, когда получим цену. Дополнительных действий пока не требуется.']
]
const scenarios = [...stages.map(([name],i)=>i===3?'Партия согласована':name)]
scenarios.splice(4,0,'Оплата получена')
function start(order){
 const {payer,items,invoice}=order
 const matched=items.filter(i=>i.status==='matched')
 const total=matched.reduce((s,i)=>s+i.lineTotalKopecks,0)
 if(total!==order.totalKopecks || matched.length!==order.processedCount || items.length!==order.totalCount || matched.some(i=>i.quantity*i.unitPriceKopecks!==i.lineTotalKopecks)) throw Error('Несовпадение данных')
 $('h1').textContent='Заявка № '+order.number
 $('#payer').innerHTML=[payer.name,'ИНН '+payer.inn,'КПП '+payer.kpp,payer.address,payer.email].map(escapeText).join('<br>')
 const mode=$('#mode'), search=$('input')
 mode.innerHTML=scenarios.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')
 let filter=0, stage, rows
 function change(n){
  mode.value=n
  stage=n>3?n-1:n
  const paid=n>=4
  const [,title,description]=stages[stage]
  const note=n===4?'Оплата за 9 позиций получена. Отгрузим 7 позиций через 2–3 рабочих дня после оплаты и ещё 2 через 5–7. Тройник подбираем отдельно.':description
  rows=items.map(i=>stage?i:{id:i.id,clientName:i.clientName,quantity:i.quantity,unit:i.unit,status:'pending'})
  $('#summary').innerHTML=`
   <div class="hero"><article>
   <small>Этап ${stage+1} из 5 · ${stages[stage][0]}</small>
   <h2>${n===4?'Готовим отгрузку':title}</h2><p>${note}</p>
   ${stage===1?'<button data-step="2">Проверить предложение</button>':stage===2?'<button data-step="3">Согласовать 9 позиций в демо</button>':''}
   ${stage?'<button class="link" id="pending">Что в подборе?</button>':''}
   </article><aside>
   <small>${stage?'Счёт '+escapeText(invoice.number):'Счёт ещё не выставлен'}</small>
   <b>${stage?money(total):'Ждём цены'}</b>
   ${stage?`<div>9 позиций · ${paid?'Оплачено':'Не оплачено'}</div>
   <a href="materials/invoice-demo.pdf" download>Скачать счёт · PDF</a>
   <span>${paid?'Исходный PDF до оплаты':'Учебный счёт · не оплачивать'}</span>`:'Оплата не требуется'}
   </aside></div>
   <ol>${stages.map(([s],i)=>`<li class="${i<=stage?'active':''}" ${i===stage?'aria-current="step"':''}><i>${i<stage?'✓':i+1}</i>${s}</li>`).join('')}</ol>`
  const next=$('[data-step]')
  if(next)next.onclick=()=>change(Number(next.dataset.step))
  if(stage)$('#pending').onclick=()=>{select(2);$('#goods').scrollIntoView()}
  select(0)
 }
 function select(index){
  filter=index
  search.value=''
  const count=rows.filter(i=>i.status==='matched').length
  $('nav').innerHTML=['Все '+rows.length,'Подобраны '+count,'В подборе '+(rows.length-count)].map((label,i)=>`<button aria-pressed="${i===index}">${label}</button>`).join('')
  document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{select(i);$('nav').children[i].focus()})
  render()
 }
 function render(){
  const q=search.value.trim().toLowerCase()
  const shown=rows.filter(i=>(!filter||i.status===(filter===1?'matched':'pending'))&&[i.clientName,i.supplierName,i.supplierSku].join(' ').toLowerCase().includes(q))
  $('#list').innerHTML=shown.map(i=>{
   const found=i.status==='matched'
   return `<article class="row"><em>${String(i.id).padStart(2,'0')}</em>
   <div><small>Ваша позиция</small>${escapeText(i.clientName)}</div>
   <div><small>${found?'Предложение · '+escapeText(i.supplierSku):'Предложение'}</small>
   ${found?escapeText(i.supplierName):'<mark>В подборе</mark>'}
   <span>${found?(stage===4?'Отгружено · срок по предложению ':'Отгрузка · ')+escapeText(i.shippingEta):'Срок уточняется'}</span></div>
   <div class="price"><small>${i.quantity} ${escapeText(i.unit)} ${found?'× '+money(i.unitPriceKopecks):''}</small>
   ${found?money(i.lineTotalKopecks):'Цена уточняется'}</div></article>`
  }).join('')||'<p>Нет подходящих позиций. <button id="reset">Сбросить фильтры</button></p>'
  if($('#reset'))$('#reset').onclick=()=>select(0)
 }
 search.oninput=render
 mode.onchange=()=>change(Number(mode.value))
 change(1)
}
fetch('materials/order.json').then(r=>r.json()).then(start).catch(()=>{
 $('#summary').innerHTML='Не удалось проверить данные заявки. <a href="">Повторить загрузку</a>'
})
