const $ = (id) => document.getElementById(id);
$("eid").textContent = chrome.runtime.id;
chrome.storage.sync.get(["server", "model"]).then((s) => {
  $("server").value = s.server || "http://127.0.0.1:8765";
  $("model").value = s.model || "qwen2.5:7b-instruct";
});
$("save").onclick = async () => {
  await chrome.storage.sync.set({ server: $("server").value.replace(/\/+$/, ""), model: $("model").value.trim() });
  $("msg").textContent = "Saved ✓";
};
