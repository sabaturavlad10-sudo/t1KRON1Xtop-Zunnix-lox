const output = document.querySelector("#status");
async function refresh() {
  const { status, at } = await chrome.storage.local.get(["status", "at"]);
  if (status)
    output.textContent = status + " · " + new Date(at).toLocaleTimeString();
}
refresh();
chrome.storage.onChanged.addListener(refresh);
document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const field = document.querySelector("input"),
    button = document.querySelector("button");
  button.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({
      code: field.value.trim(),
    });
    field.value = "";
    if (result.error) output.textContent = result.error;
    else await refresh();
  } finally {
    button.disabled = false;
  }
};
