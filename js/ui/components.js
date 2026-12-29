// Presentation-only components. Reuse native interactive elements and preserve action handlers.
import { esc } from '../core/utils.js';
import { ic } from './icons.js';

export function pageHeader({title, subtitle='', leading='', actions=''}) {
  return `${leading}<h1>${esc(title)}${subtitle ? `<span class="sub">${esc(subtitle)}</span>` : ''}</h1>${actions}`;
}
export function card(content, variant='') {
  return `<section class="card ${esc(variant)}">${content}</section>`;
}
export function actionLink({href, label, icon='', variant='primary'}) {
  return `<a class="btn ${esc(variant)}" href="${esc(href)}">${icon?ic(icon):''}${esc(label)}</a>`;
}
// detail is locally composed HTML (translated/escaped at caller); label is text.
export function listRow({href, icon, label, detail=''}) {
  return `<a class="ui-list-row" href="${esc(href)}"><span class="mi">${ic(icon)}</span><span class="txt">${esc(label)}${detail?`<small>${detail}</small>`:''}</span><span class="chev ui-chevron" aria-hidden="true">${ic('right')}</span></a>`;
}
export function emptyCard({title, text, action='', icon='wallet'}) {
  return card(`<div class="art" aria-hidden="true">${ic(icon)}</div><h3>${esc(title)}</h3><p class="small">${esc(text)}</p>${action}`,'empty ui-empty');
}
export function showToast(el, msg) {
  el.textContent = msg;
  el.hidden = false;
}
