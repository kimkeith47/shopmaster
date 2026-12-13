/* =====================================
   SHOPMASTER — SALES ENGINE
===================================== */

(() => {
  const api = window.ShopMasterApi;
  const $ = id => document.getElementById(id);

  let products = [];
  let cart = [];

  const money = value =>
    new Intl.NumberFormat("en-UG", {
      style: "currency",
      currency: "UGX",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);

  function productName(product) {
    return product.productName || product.name || product.title || "Unnamed product";
  }

  function productPrice(product) {
    return Number(product.sellingPrice ?? product.price ?? 0);
  }

  function productStock(product) {
    return Number(product.quantity ?? product.stock ?? product.availableStock ?? 0);
  }

  async function loadProducts() {
    const list = $("product-results");
    if (!list) return;

    list.innerHTML = `<p class="muted">Loading products...</p>`;

    try {
      const response = await api.getCollection("products");
      products = response.documents || [];

      renderProducts(products);
    } catch (error) {
      list.innerHTML =
        `<p class="muted">Products could not be loaded. Connect the product-list backend operation.</p>`;
      console.error(error);
    }
  }

  function renderProducts(items) {
    const list = $("product-results");
    if (!list) return;

    if (!items.length) {
      list.innerHTML = `<p class="muted">No products found.</p>`;
      return;
    }

    list.innerHTML = items.map(product => `
      <button class="product-result"
        data-product-id="${escapeHTML(product.$id)}">
        <span>
          <strong>${escapeHTML(productName(product))}</strong>
          <small>${productStock(product)} available</small>
        </span>
        <strong>${money(productPrice(product))}</strong>
      </button>
    `).join("");
  }

  function addProduct(product) {
    if (productStock(product) <= 0) {
      alert("This product is out of stock.");
      return;
    }

    const existing = cart.find(item => item.id === product.$id);

    if (existing) {
      if (existing.quantity >= productStock(product)) {
        alert("There is not enough stock available.");
        return;
      }
      existing.quantity++;
    } else {
      cart.push({
        id: product.$id,
        name: productName(product),
        price: productPrice(product),
        available: productStock(product),
        quantity: 1
      });
    }

    renderCart();
  }

  function renderCart() {
    const container = $("cart-items");
    if (!container) return;

    if (!cart.length) {
      container.innerHTML = `<p class="muted">Your cart is empty.</p>`;
    } else {
      container.innerHTML = cart.map(item => `
        <div class="cart-row">
          <div>
            <strong>${escapeHTML(item.name)}</strong>
            <small>${money(item.price)} each</small>
          </div>
          <div class="cart-controls">
            <button data-cart-action="minus" data-id="${item.id}">−</button>
            <span>${item.quantity}</span>
            <button data-cart-action="plus" data-id="${item.id}">+</button>
            <strong>${money(item.price * item.quantity)}</strong>
            <button data-cart-action="remove" data-id="${item.id}">×</button>
          </div>
        </div>
      `).join("");
    }

    const total = cart.reduce(
      (sum, item) => sum + item.price * item.quantity, 0
    );

    if ($("sale-total")) $("sale-total").textContent = money(total);
    calculateChange();
  }

  function calculateChange() {
    const total = cart.reduce(
      (sum, item) => sum + item.price * item.quantity, 0
    );

    const paid = Number($("amount-paid")?.value || 0);
    const change = paid - total;

    if ($("sale-change")) {
      $("sale-change").textContent = money(Math.max(0, change));
    }

    if ($("complete-sale")) {
      $("complete-sale").disabled =
        !cart.length || paid < total;
    }
  }

  async function completeSale() {
    const total = cart.reduce(
      (sum, item) => sum + item.price * item.quantity, 0
    );

    const amountPaid = Number($("amount-paid")?.value || 0);
    const paymentMethod = $("payment-method")?.value || "";

    if (!cart.length) return alert("Add products first.");
    if (!paymentMethod) return alert("Select a payment method.");
    if (amountPaid < total) return alert("Amount paid is insufficient.");

    const button = $("complete-sale");
    button.disabled = true;
    button.textContent = "Saving...";

    try {
      // Backend operation and payload must be matched to the
      // deployed ShopMaster function before live sales are enabled.
      const result = await api.execute("createSale", {
        items: cart.map(item => ({
          productId: item.id,
          quantity: item.quantity,
          unitPrice: item.price
        })),
        paymentMethod,
        amountPaid,
        total
      });

      alert(result.message || "Sale recorded successfully.");
      cart = [];
      $("amount-paid").value = "";
      renderCart();
      await loadProducts();

    } catch (error) {
      alert(error.message || "Sale could not be saved.");
    } finally {
      button.disabled = false;
      button.textContent = "Complete Sale";
      calculateChange();
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  document.addEventListener("click", event => {
    const productButton = event.target.closest("[data-product-id]");
    if (productButton) {
      const product = products.find(
        item => item.$id === productButton.dataset.productId
      );
      if (product) addProduct(product);
    }

    const cartButton = event.target.closest("[data-cart-action]");
    if (cartButton) {
      const item = cart.find(
        entry => entry.id === cartButton.dataset.id
      );
      if (!item) return;

      if (cartButton.dataset.cartAction === "plus") {
        if (item.quantity < item.available) item.quantity++;
        else alert("Available stock limit reached.");
      }

      if (cartButton.dataset.cartAction === "minus") {
        item.quantity--;
        if (item.quantity <= 0) {
          cart = cart.filter(entry => entry.id !== item.id);
        }
      }

      if (cartButton.dataset.cartAction === "remove") {
        cart = cart.filter(entry => entry.id !== item.id);
      }

      renderCart();
    }
  });

  document.addEventListener("input", event => {
    if (event.target.id === "product-search") {
      const query = event.target.value.toLowerCase();

      renderProducts(products.filter(product =>
        productName(product).toLowerCase().includes(query)
      ));
    }

    if (event.target.id === "amount-paid") {
      calculateChange();
    }
  });

  $("complete-sale")?.addEventListener("click", completeSale);

  document.addEventListener("DOMContentLoaded", () => {
    loadProducts();
    renderCart();
  });

  window.ShopMasterSales = {
    loadProducts,
    addProduct,
    getCart: () => [...cart]
  };
})();