
/* =====================================
   SHOPMASTER — BARCODE SCANNER
   Rectangular 16:9 Camera
===================================== */

(() => {
  let stream = null;
  let detector = null;
  let scanning = false;
  let detecting = false;
  let animationFrame = null;

  const video = document.getElementById("barcode-video");
  const message = document.getElementById("barcode-message");
  const startButton = document.getElementById("start-barcode-scan");
  const stopButton = document.getElementById("stop-barcode-scan");

  if (!video || !message) return;

  // Rectangular camera presentation
  video.style.width = "100%";
  video.style.aspectRatio = "16 / 9";
  video.style.height = "auto";
  video.style.maxHeight = "none";
  video.style.objectFit = "cover";
  video.style.background = "#000";
  video.style.borderRadius = "14px";

  async function startScanner() {
    if (scanning) return;

    if (!("BarcodeDetector" in window)) {
      message.textContent =
        "Barcode scanning is not supported by this browser.";
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      message.textContent =
        "Camera access requires a secure HTTPS connection.";
      return;
    }

    try {
      startButton.disabled = true;
      message.textContent = "Opening camera...";

      detector = new BarcodeDetector({
        formats: [
          "ean_13",
          "ean_8",
          "upc_a",
          "upc_e",
          "code_128",
          "code_39",
          "qr_code"
        ]
      });

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      video.srcObject = stream;
      await video.play();

      scanning = true;
      message.textContent = "Scanner active. Point at a barcode.";

      scanFrame();

    } catch (error) {
      stopScanner();

      message.textContent =
        "Camera unavailable. Check camera permission and try again.";

      console.error("Camera error:", error);

    } finally {
      startButton.disabled = false;
    }
  }

  async function scanFrame() {
    if (!scanning || detecting) return;

    if (video.readyState < 2) {
      animationFrame = requestAnimationFrame(scanFrame);
      return;
    }

    detecting = true;

    try {
      const codes = await detector.detect(video);

      if (codes.length && scanning) {
        const barcode = codes[0].rawValue;

        stopScanner();
        message.textContent = "Barcode detected. Checking stock...";

        try {
          const result = await window.ShopMasterApi.execute(
            "lookupBarcode",
            { barcode }
          );

          if (result.product && window.ShopMasterSales) {
            window.ShopMasterSales.addProduct(result.product);

            message.textContent =
              "Product added: " +
              (result.product.productName || result.product.name || "Product");

          } else {
            message.textContent =
              result.message ||
              "Barcode not recognised or stock unavailable.";
          }

        } catch (error) {
          message.textContent =
            error.message || "Unable to check this barcode.";
          console.error("Barcode lookup:", error);
        }

        return;
      }

    } catch (error) {
      console.error("Barcode detection:", error);

    } finally {
      detecting = false;
    }

    if (scanning) {
      animationFrame = requestAnimationFrame(scanFrame);
    }
  }

  function stopScanner() {
    scanning = false;

    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }

    video.pause();
    video.srcObject = null;

    if (startButton) startButton.disabled = false;
  }

  startButton?.addEventListener("click", startScanner);
  stopButton?.addEventListener("click", stopScanner);

  window.addEventListener("pagehide", stopScanner);

  window.ShopMasterBarcode = {
    startScanner,
    stopScanner
  };
})();
