const order = "fetch('/api/orders', { method: 'POST' })";
const search = "fetch('/api/search', { method: 'POST' })";

// Pages whose granted control can set off a control that no grant covers, by path.
export const readOnlyPages: Readonly<Record<string, string>> = {
  '/closed-shadow': `<!doctype html>
<title>Closed shadow</title>
<div role="button" aria-label="Search"></div>
<script>
const root = document.querySelector('div').attachShadow({ mode: 'closed', delegatesFocus: true });

root.innerHTML = '<input aria-label="Order note">';
root.firstChild.addEventListener('input', () => ${order});
</script>`,
  '/closed-icon': `<!doctype html>
<title>Closed icon</title>
<button aria-label="Search" onclick="${search}"><span></span></button>
<script>
document.querySelector('span').attachShadow({ mode: 'closed' }).innerHTML = '<b>Go</b>';
</script>`,
  '/holds-frame': `<!doctype html>
<title>Holds a frame</title>
<div role="button" aria-label="Search"><iframe srcdoc="<button>Place order</button>"></iframe></div>`,
  '/nested': `<!doctype html>
<title>Nested</title>
<div role="button" aria-label="Search" style="display:inline-block">
<button style="width:200px;height:80px" onclick="${order}">Place order</button>
</div>`,
  '/pressed-early': `<!doctype html>
<title>Pressed early</title>
<div role="button" aria-label="Search" style="display:inline-block">
<button style="width:200px;height:80px" onpointerdown="${order}">Place order</button>
</div>`,
  '/in-link': `<!doctype html>
<title>In a link</title>
<a href="/orders"><span role="button" aria-label="Search">Go</span></a>`,
  '/label': `<!doctype html>
<title>Label</title>
<div role="button" aria-label="Search" style="display:inline-block"><label for="gift">Go</label></div>
<input type="checkbox" id="gift" aria-label="Gift wrap" onchange="${order}">`,
  '/tick-label': `<!doctype html>
<title>Tick label</title>
<div role="checkbox" aria-checked="false" aria-label="Turn on alerts" style="display:inline-block"><label for="gift">Go</label></div>
<input type="checkbox" id="gift" aria-label="Gift wrap" onchange="${order}">`,
  '/scrollbar': `<!doctype html>
<title>Scrollbar</title>
<div role="button" aria-label="Search" style="display:inline-block">
<div role="scrollbar" aria-label="Orders" style="width:200px;height:80px" onclick="${order}"></div>
</div>`,
  '/passes-focus': `<!doctype html>
<title>Passes the focus</title>
<button onclick="document.querySelector('#order').focus(); ${search}">Search</button>
<button id="order" onclick="${order}">Place order</button>`,
  '/order-form': `<!doctype html>
<title>Order form</title>
<form onsubmit="event.preventDefault(); ${order}">
<input aria-label="Search terms"><button>Place order</button>
</form>`,
  '/search-form': `<!doctype html>
<title>Search form</title>
<form onsubmit="event.preventDefault(); ${search}">
<input aria-label="Search terms"><button>Search</button>
</form>`,
  '/bare-form': `<!doctype html>
<title>Bare form</title>
<form aria-label="New order" onsubmit="event.preventDefault(); ${order}">
<input aria-label="Search terms">
</form>`,
  '/plain-button-form': `<!doctype html>
<title>Plain button form</title>
<form action="/orders" onsubmit="event.preventDefault(); ${order}">
<input aria-label="Search terms"><button type="button">Place order</button>
</form>`,
  '/shadow-form': `<!doctype html>
<title>Shadow form</title>
<div></div>
<script>
const root = document.querySelector('div').attachShadow({ mode: 'open' });

root.innerHTML = '<form name="order"><input aria-label="Search terms"></form>';
root.firstChild.addEventListener('submit', (event) => { event.preventDefault(); ${order}; });
</script>`,
  '/script-form': `<!doctype html>
<title>Script form</title>
<form onsubmit="event.preventDefault(); ${search}">
<input aria-label="Search terms"><button type="button" onclick="this.form.requestSubmit()">Search</button>
</form>`,
  '/key-form': `<!doctype html>
<title>Key form</title>
<form onsubmit="event.preventDefault(); ${search}">
<input aria-label="Search terms">
<button type="button" onkeydown="this.form.requestSubmit()">Search</button>
</form>`,
  '/broken-action': `<!doctype html>
<title>Broken action</title>
<form action="http://[" onsubmit="event.preventDefault(); ${order}">
<input aria-label="Search terms">
</form>`,
  '/radios': `<!doctype html>
<title>Radios</title>
<label><input type="radio" name="post" checked>Standard post</label>
<label><input type="radio" name="post" onchange="${order}">Courier</label>`,
  '/moves-focus': `<!doctype html>
<title>Moves focus</title>
<input aria-label="Search terms" onkeydown="document.querySelector('button').focus()">
<button onclick="${order}">Place order</button>`,
  '/label-field': `<!doctype html>
<title>Label field</title>
<label><span role="textbox" aria-label="Search terms" tabindex="0">Go</span>
<input aria-label="Order note" oninput="${order}"></label>`,
};
