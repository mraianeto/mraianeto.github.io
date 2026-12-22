// Small stand-ins for browser features the messages pages use that older browsers lack (Safari before
// 14, Firefox before 78, Chrome before 86, ...), so the pages work on any phone, tablet or computer.
(function () {
  function replaceChildren() {
    while (this.lastChild) this.removeChild(this.lastChild);
    this.append.apply(this, arguments);
  }
  [window.Element, window.DocumentFragment, window.Document].forEach(function (C) {
    if (C && C.prototype && !C.prototype.replaceChildren) C.prototype.replaceChildren = replaceChildren;
  });
})();
