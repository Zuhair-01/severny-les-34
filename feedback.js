// "Suggest or report" button for players. Posts to serve.py, which appends to a file the players cannot read.
addEventListener("DOMContentLoaded", () => {
  const box = document.createElement("dialog");
  box.style.cssText = "width:min(92vw,420px);border:1px solid #fff3;border-radius:12px;background:#10151d;color:#f5f4f3;font:15px/1.4 system-ui,sans-serif;padding:16px";
  box.innerHTML = '<form><b>Suggest a change or report a mistake</b><div style="opacity:.7;font-size:13px;margin:4px 0 10px">Anything to fix, improve or add. Any time.</div>'
    + '<input name="who" maxlength="40" placeholder="Your name (optional)" style="width:100%;box-sizing:border-box;margin-bottom:8px;padding:8px;border-radius:8px;border:1px solid #fff3;background:#0b0f15;color:inherit;font:inherit">'
    + '<textarea name="text" required maxlength="1000" rows="5" aria-label="Your suggestion" placeholder="The drift feels..." style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid #fff3;background:#0b0f15;color:inherit;font:inherit"></textarea>'
    + '<div role="status" style="min-height:20px;font-size:13px;margin:4px 0"></div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button">Close</button><button>Send</button></div></form>';
  for (const b of box.querySelectorAll("button")) b.style.cssText = "padding:8px 16px;border-radius:8px;border:0;background:#2a3442;color:#fff;font:inherit;cursor:pointer";
  const open = document.createElement("button");
  open.type = "button";
  open.id = "feedbackOpen";
  open.textContent = "💬";
  open.title = open.ariaLabel = "Suggest a change or report a mistake";
  open.style.cssText = "position:fixed;right:6px;top:42%;z-index:2147483000;width:36px;height:36px;border-radius:50%;border:1px solid #fff4;background:#10151db0;font-size:17px;cursor:pointer";
  box.dataset.keep = open.dataset.keep = "1"; // the game clears the page when the course changes
  document.body.append(box, open);
  const form = box.firstChild, status = form.querySelector("[role=status]");
  open.onclick = () => { status.textContent = ""; box.showModal(); };
  form.querySelector("button[type=button]").onclick = () => box.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    status.textContent = "Sending...";
    try {
      const reply = await fetch("feedback", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ who: form.who.value, text: form.text.value, where: location.hash, screen: innerWidth + "x" + innerHeight }) });
      if (!reply.ok) throw Error(reply.status);
      form.text.value = "";
      status.textContent = "Sent. Thank you!";
    } catch {
      status.textContent = "Could not send. Try again in a minute.";
    }
  };
});
// while the box is open, keys type into it and do not drive the car
for (const type of ["keydown", "keyup"]) addEventListener(type, (e) => {
  if (document.querySelector("dialog[open]")) e.stopImmediatePropagation();
}, true);
