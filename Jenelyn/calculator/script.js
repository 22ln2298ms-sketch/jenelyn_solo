const display = document.getElementById("display");
let expr = "0";

function isOp(c){ 
  return ["+","-","*","/"].includes(c); 
}

function update(){
  display.textContent = expr
    .replaceAll("*","×")
    .replaceAll("/","÷");
}

function safeEval(e){
  // allow only valid math characters
  if (!/^[0-9+\-*/().\s]+$/.test(e)) throw new Error("bad");
  return Function(`"use strict"; return (${e});`)();
}

function lastChar(){
  return expr[expr.length - 1];
}

document.querySelector(".keys").addEventListener("click", e => {
  const b = e.target.closest("button");
  if(!b) return;

  /* ================= NUMBERS ================= */
  if (b.dataset.num !== undefined){
    const n = b.dataset.num;

    // replace leading zero
    if (expr === "0") expr = n;
    else expr += n;

    update();
    return;
  }

  /* ================= OPERATORS ================= */
  if (b.dataset.op){
    const op = b.dataset.op;
    const last = lastChar();

    // UNARY MINUS support
    // start expression with "-"
    if (op === "-" && expr === "0"){
      expr = "-";
      update();
      return;
    }

    // allow negative numbers after operators: 5 * -2
    if (op === "-" && isOp(last)){
      // prevent "--" spam
      if (last === "-") return;
      expr += "-";
      update();
      return;
    }

    // prevent other operators after "-"
    if (expr === "-") return;

    // replace last operator
    if (isOp(last)) expr = expr.slice(0, -1) + op;
    else expr += op;

    update();
    return;
  }

  /* ================= DOT ================= */
  if (b.dataset.action === "dot"){
    const parts = expr.split(/[+\-*/]/);
    const seg = parts.at(-1) ?? "";

    if (!seg.includes(".")){
      if (isOp(lastChar()) || expr === "-") expr += "0.";
      else expr += ".";
      update();
    }
    return;
  }

  /* ================= CLEAR ================= */
  if (b.dataset.action === "clear"){
    expr = "0";
    update();
    return;
  }

  /* ================= BACKSPACE ================= */
  if (b.dataset.action === "back"){
    expr = expr.length > 1 ? expr.slice(0, -1) : "0";
    if (expr === "-" || expr === "") expr = "0";
    update();
    return;
  }

  /* ================= PERCENT ================= */
  if (b.dataset.action === "percent"){
    const last = lastChar();
    if (expr === "-" || isOp(last)) return;

    const lastOp = Math.max(
      expr.lastIndexOf("+"),
      expr.lastIndexOf("-"),
      expr.lastIndexOf("*"),
      expr.lastIndexOf("/")
    );

    const head = lastOp === -1 ? "" : expr.slice(0, lastOp + 1);
    const seg  = lastOp === -1 ? expr : expr.slice(lastOp + 1);

    const num = Number(seg);
    if (!Number.isFinite(num)) return;

    expr = head + String(num / 100);
    update();
    return;
  }

  /* ================= EQUALS ================= */
  if (b.dataset.action === "equals"){
    const last = lastChar();
    if (expr === "-" || isOp(last)) return;

    try{
      const result = safeEval(expr);
      if (!Number.isFinite(result)) throw new Error();
      expr = Number.isInteger(result)
        ? String(result)
        : String(+result.toFixed(12));
    }catch{
      expr = "0";
    }

    update();
    return;
  }
});

update();
