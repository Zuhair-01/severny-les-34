// Public page: the 💬 button opens the owner's Instagram. No server, no form.
addEventListener("DOMContentLoaded", () => {
  const link = document.createElement("a");
  link.id = "feedbackOpen";
  link.href = "https://www.instagram.com/zuhair._wazzour";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "💬";
  link.title = link.ariaLabel = "Contact on Instagram";
  link.dataset.keep = "1"; // the game clears the page when the course changes
  link.style.cssText = "position:fixed;right:6px;top:42%;z-index:2147483000;width:36px;height:36px;border-radius:50%;border:1px solid #fff4;background:#10151db0;font-size:17px;display:flex;align-items:center;justify-content:center;text-decoration:none;color:inherit";
  document.body.append(link);
});
