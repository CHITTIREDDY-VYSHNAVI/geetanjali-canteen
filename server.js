const http = require("http");
const fs = require("fs");
const path = require("path");
const querystring = require("querystring");

const PORT = 3000;
const ORDERS_FILE = path.join(__dirname, "data", "orders.json");

// Menu pricing constants
const PRICES = {
  biryani: 120,
  dosa: 60,
  tea: 15,
};

// Helper: Read existing orders or initialize an empty array
function getOrders() {
  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, JSON.stringify([], null, 2));
    return [];
  }
  const rawData = fs.readFileSync(ORDERS_FILE, "utf-8");
  return JSON.parse(rawData || "[]");
}

// Helper: Generate incremental Order ID (ORD-1001, ORD-1002, ...)
function generateOrderId(orders) {
  if (orders.length === 0) return "ORD-1001";
  const lastOrder = orders[orders.length - 1];
  const lastNumber = parseInt(lastOrder.orderId.split("-")[1], 10);
  return `ORD-${lastNumber + 1}`;
}

// Create the HTTP Server
const server = http.createServer((req, res) => {
  // 1. SERVE STATIC CSS FILE
  if (req.method === "GET" && req.url === "/style.css") {
    const cssPath = path.join(__dirname, "public", "style.css");
    fs.readFile(cssPath, (err, data) => {
      if (err) {
        res.writeHead(500);
        return res.end("Error loading stylesheet");
      }
      res.writeHead(200, { "Content-Type": "text/css" });
      res.end(data);
    });
  }

  // 2. INPUT PAGE (GET /)
  else if (req.method === "GET" && req.url === "/") {
    const htmlPath = path.join(__dirname, "views", "index.html");
    fs.readFile(htmlPath, (err, data) => {
      if (err) {
        res.writeHead(500);
        return res.end("Error loading home page");
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(data);
    });
  }

  // 3. OUTPUT PAGE & ORDER SAVING (POST /bill)
  else if (req.method === "POST" && req.url === "/bill") {
    let body = "";

    // Collect incoming data chunks from the HTTP request stream
    req.on("data", (chunk) => {
      body += chunk.toString();
    });

    // Once all chunks arrive, parse the form and calculate the bill
    req.on("end", () => {
      const formData = querystring.parse(body);

      const studentName = (formData.studentName || "Guest").trim();
      const biryaniQty = Math.max(0, parseInt(formData.biryaniQty, 10) || 0);
      const dosaQty = Math.max(0, parseInt(formData.dosaQty, 10) || 0);
      const teaQty = Math.max(0, parseInt(formData.teaQty, 10) || 0);

      // Calculate itemized totals
      const items = [];
      if (biryaniQty > 0) {
        items.push({ name: "Veg biryani", qty: biryaniQty, price: PRICES.biryani, total: biryaniQty * PRICES.biryani });
      }
      if (dosaQty > 0) {
        items.push({ name: "Masala dosa", qty: dosaQty, price: PRICES.dosa, total: dosaQty * PRICES.dosa });
      }
      if (teaQty > 0) {
        items.push({ name: "Tea", qty: teaQty, price: PRICES.tea, total: teaQty * PRICES.tea });
      }

      const subtotal = items.reduce((sum, item) => sum + item.total, 0);
      const gst = Number((subtotal * 0.05).toFixed(2));
      const grandTotal = Number((subtotal + gst).toFixed(2));

      // Load existing orders, generate ID, and save to data/orders.json
      const orders = getOrders();
      const orderId = generateOrderId(orders);
      const orderDate = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

      const newOrder = {
        orderId,
        studentName,
        date: orderDate,
        items,
        subtotal,
        gst,
        total: grandTotal,
      };

      orders.push(newOrder);
      fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));

      // Build HTML table rows for ordered items
      const itemRowsHtml = items.length > 0
        ? items.map((item) => `<tr><td>${item.name}</td><td>${item.qty}</td><td>₹${item.total.toFixed(2)}</td></tr>`).join("")
        : `<tr><td colspan="3" style="text-align:center; color:#6b7280;">No items selected</td></tr>`;

      // Read bill.html and inject dynamic values
      const billTemplatePath = path.join(__dirname, "views", "bill.html");
      fs.readFile(billTemplatePath, "utf-8", (err, html) => {
        if (err) {
          res.writeHead(500);
          return res.end("Error rendering bill");
        }

        const renderedHtml = html
          .replace("{{ORDER_ID}}", orderId)
          .replace("{{STUDENT_NAME}}", studentName)
          .replace("{{ORDER_DATE}}", orderDate)
          .replace("{{ITEM_ROWS}}", itemRowsHtml)
          .replace("{{SUBTOTAL}}", subtotal.toFixed(2))
          .replace("{{GST}}", gst.toFixed(2))
          .replace("{{TOTAL}}", grandTotal.toFixed(2));

        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(renderedHtml);
      });
    });
  }

  // 4. HANDLE 404 NOT FOUND
  else {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("404 - Page Not Found");
  }
});

server.listen(PORT, () => {
  console.log(`Geetanjali canteen server running at http://localhost:${PORT}`);
});