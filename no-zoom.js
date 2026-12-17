// すばやく2回タップした時に、画面が拡大しないようにする。1回ずつのタップやボタンは、そのまま効く。
// 個別に touch-action を決めている所（操作ボタンや一覧のスクロール）は、そちらが優先される。
{
  const style = document.createElement('style');
  style.textContent = '*{touch-action:manipulation}';
  document.head.prepend(style);
  // iPhone の Safari 用。touch-action だけでは拡大することがある
  document.addEventListener('dblclick', e => e.preventDefault(), {passive:false});
}
