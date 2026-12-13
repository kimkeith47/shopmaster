/* =====================================
   SHOPMASTER — BARCODE SCANNER
===================================== */

(() => {
  let stream = null;
  let detector = null;
  let scanning = false;

  const video = document.getElementById("barcode-video");
  const message = document.getElementById("barcode-message");

  async function startScanner() {
    if (!video) return;

    if (!("BarcodeDetector" in window)) {
      message.textContent =
        "Barcode scanning is not supported by this browser.";
      return;
    }

    try {
      detector = new BarcodeDetector({
        formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"]
      });

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } }
      });

      video.srcObject = stream;
      await video.play();

      scanning = true;
      message.textContent = "Point your camera at a barcode.";
      scanFrame();
    } catch (error) {
      message.textContent = "Camera unavailable. Allow camera permission and try again.";
      console.error(error);
    }
  }

  async function scanFrame() {
    if (!scanning) return;

    try {
      const codes = await detector.detect(video);

      if (codes.length) {
        const barcode = codes[0].rawValue;
        stopScanner();
        message.textContent = "Barcode detected: " + barcode;

        // The backend must look up the individual stock unit
        // and verify it has not already been sold.
        const result = await window.ShopMasterApi.execute(
          "lookupBarcode",
          { barcode }
        );

        if (result.product && window.ShopMasterSales) {
          window.ShopMasterSales.addProduct(result.product);
        } else {
          message.textContent =
            result.message || "Barcode not recognised or stock unavailable.";
        }

        return;
      }
    } catch (error) {
      console.error("Barcode scan:", error);
    }

    requestAnimationFrame(scanFrame);
  }

  function stopScanner() {
    scanning = false;

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }

    if (video) video.srcObject = null;
  }

  document.getElementById("start-barcode-scan")
    ?.addEventListener("click", startScanner);

  document.getElementById("stop-barcode-scan")
    ?.addEventListener("click", stopScanner);

  window.addEventListener("pagehide", stopScanner);

  window.ShopMasterBarcode = { startScanner, stopScanner };
})();