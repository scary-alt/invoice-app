const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const PDFDocument = require("pdfkit");
const fs = require("fs");

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: "50mb" }));

// USERS DATA
const managerUser = { username: 'manager', password: '123456', role: 'manager', name: 'Manager' };
let staffUsers = []; // Manager creates these
let managerProducts = [
    { id: 1, name: "Server Maintenance", baseRate: 500 },
    { id: 2, name: "Water Purifier Service", baseRate: 300 },
    { id: 3, name: "AMC Renewal", baseRate: 2000 }
];
let invoicesHistory = [];

// WHATSAPP
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: false, args: ["--no-sandbox", "--disable-setuid-sandbox"] }
});
client.on("qr", qr => { qrcode.generate(qr, { small: true }); console.log("📱 SCAN QR"); });
client.on("ready", () => console.log("✅ WHATSAPP READY"));
client.initialize();

// AUTH
app.post('/auth/login', (req, res) => {
    const { username, password } = req.body;
    
    if(username === managerUser.username && password === managerUser.password) {
        res.json({ success: true, user: managerUser, role: 'manager' });
    } else {
        const staff = staffUsers.find(s => s.username === username && s.password === password);
        if(staff) {
            res.json({ success: true, user: staff, role: 'staff' });
        } else {
            res.json({ success: false });
        }
    }
});

// MANAGER ROUTES
app.get('/manager/products', (req, res) => res.json(managerProducts));
app.post('/manager/products', (req, res) => {
    const newProduct = { id: Date.now(), ...req.body };
    managerProducts.push(newProduct);
    res.json({ success: true });
});
app.delete('/manager/products/:id', (req, res) => {
    managerProducts = managerProducts.filter(p => p.id != req.params.id);
    res.json({ success: true });
});

app.get('/manager/staff', (req, res) => res.json(staffUsers));
app.post('/manager/staff', (req, res) => {
    const newStaff = { id: Date.now(), ...req.body, role: 'staff' };
    staffUsers.push(newStaff);
    console.log("👤 Created staff:", newStaff.username);
    res.json({ success: true });
});
app.delete('/manager/staff/:username', (req, res) => {
    staffUsers = staffUsers.filter(s => s.username != req.params.username);
    res.json({ success: true });
});

app.get('/manager/invoices', (req, res) => res.json(invoicesHistory));

// SEND INVOICE
app.post("/send", async (req, res) => {
    try {
        const data = req.body;
        const phone = "91" + data.phone + "@c.us";
        
        // SAVE TO HISTORY
        invoicesHistory.unshift({ ...data, timestamp: new Date() });
        if(invoicesHistory.length > 1000) invoicesHistory.pop();
        
        // PDF GENERATION (UNCHANGED)
       const fileName = `invoice_${data.invoiceNo}.pdf`;
        const doc = new PDFDocument({ size: "A4", margin: 20 });
       const path = require("path");

const filePath = path.join(__dirname, "invoices", fileName);
doc.pipe(fs.createWriteStream(filePath));
        
        // TITLE + DETAILS (YOUR ORIGINAL CODE - UNCHANGED)
        doc.fontSize(22).font("Helvetica-Bold").text("TAX INVOICE", { align: "center" });
        let startY = 70;
        doc.rect(20, startY, 555, 190).stroke();
        doc.moveTo(297, startY).lineTo(297, startY + 190).stroke();
        
        // Service details (unchanged)
        doc.fontSize(16).font("Helvetica-Bold").text("Service Franchise Details", 30, startY + 10);
        doc.moveTo(30, startY + 35).lineTo(280, startY + 35).stroke();
        doc.fontSize(11).font("Helvetica")
            .text("Sri Rajammatalli Services", 30, startY + 45)
            .text("36TH WARD SEEPANNAIDU PETA,", 30, startY + 65)
            .text("BYRIVANI PETA,", 30, startY + 82)
            .text("SRIKAKULAM, ANDHRA PRADESH", 30, startY + 99)
            .text("PIN : 532410", 30, startY + 116)
            .text("Phone : 9440756347", 30, startY + 133)
            .text("GST No : 37CXAPP7891R2Z9", 30, startY + 150);
        
        // Customer details
        doc.fontSize(16).font("Helvetica-Bold").text("Customer Details", 310, startY + 10);
        doc.moveTo(310, startY + 35).lineTo(560, startY + 35).stroke();
        doc.fontSize(11).font("Helvetica")
            .text(data.customer, 310, startY + 45)
            .text(data.address, 310, startY + 70, { width: 230 })
            .text("Phone : " + data.phone, 310, startY + 120)
            .text("GST No : " + data.gst, 310, startY + 145);
        
        // Invoice header
        let invoiceY = 275;
        doc.rect(20, invoiceY, 555, 30).stroke();
        doc.fontSize(11).font("Helvetica-Bold").text("Invoice No : " + data.invoiceNo, 35, invoiceY + 10);
        doc.text("Date : " + data.date, 420, invoiceY + 10);
        
        // Table
        let tableY = 330, rowHeight = 28, columns = [20, 55, 190, 285, 335, 420, 490, 575];
        doc.rect(20, tableY, 555, rowHeight).stroke();
        columns.forEach(x => doc.moveTo(x, tableY).lineTo(x, tableY + rowHeight).stroke());
        doc.fontSize(10).font("Helvetica-Bold")
            .text("SN", 28, tableY + 9).text("Product", 90, tableY + 9)
            .text("HSN", 215, tableY + 9).text("Qty", 300, tableY + 9)
            .text("Base", 355, tableY + 9).text("GST", 440, tableY + 9)
            .text("Total", 515, tableY + 9);
        
        let currentY = tableY + rowHeight;
        let subtotal = 0, gstTotal = 0, grandTotal = 0;
        data.products.forEach((p, index) => {
            let base = Number(p.baseRate) * p.qty;
            subtotal += base;
            gstTotal += Number(p.gst);
            grandTotal += Number(p.amount);
            
            doc.rect(20, currentY, 555, rowHeight).stroke();
            columns.forEach(x => doc.moveTo(x, currentY).lineTo(x, currentY + rowHeight).stroke());
            doc.fontSize(10).font("Helvetica")
                .text(index + 1, 28, currentY + 9)
                .text(p.product, 65, currentY + 9, { width: 110 })
                .text("84 21 99 00", 205, currentY + 9)
                .text(p.qty, 300, currentY + 9)
                .text(p.baseRate, 350, currentY + 9)
                .text(p.gst, 440, currentY + 9)
                .text(p.amount, 510, currentY + 9);
            currentY += rowHeight;
        });
        
     

currentY += 20;

// BOX POSITION
let tx = 320;
let ty = currentY;
let tw = 260;
let th = 90;

// FORCE FULL RECTANGLE (ALL SIDES)
doc.lineWidth(1);

// Outer box (this already includes RIGHT BORDER)
doc.rect(tx, ty, tw, th).stroke();

// Optional reinforcement (ensures visibility in PDF viewer)
doc.moveTo(tx, ty).lineTo(tx, ty + th).stroke();           // LEFT
doc.moveTo(tx + tw, ty).lineTo(tx + tw, ty + th).stroke(); // RIGHT
doc.moveTo(tx, ty).lineTo(tx + tw, ty).stroke();           // TOP
doc.moveTo(tx, ty + th).lineTo(tx + tw, ty + th).stroke(); // BOTTOM

// ROW LINES
doc.moveTo(tx, ty + 30).lineTo(tx + tw, ty + 30).stroke();
doc.moveTo(tx, ty + 60).lineTo(tx + tw, ty + 60).stroke();

// COLUMN DIVIDER
doc.moveTo(tx + 170, ty).lineTo(tx + 170, ty + th).stroke();

// TEXT
doc.font("Helvetica");

doc.fontSize(11).font("Helvetica-Bold")
   .text("Subtotal", tx + 10, ty + 10)
   .text("GST Total", tx + 10, ty + 40)
   .text("Grand Total", tx + 10, ty + 70);

doc.fontSize(11).font("Helvetica")
   .text(subtotal.toFixed(2), tx + 190, ty + 10)
   .text(gstTotal.toFixed(2), tx + 190, ty + 40);

doc.fontSize(13).font("Helvetica-Bold")
   .text(grandTotal.toFixed(2), tx + 190, ty + 70);

doc.end();
        
        // SEND
        setTimeout(async () => {
            const media = MessageMedia.fromFilePath(fileName);
            await client.sendMessage(phone, media, { 
                caption: `📄 GST Invoice - ${data.customer}\nSri Rajammatalli Services` 
            });
            fs.unlinkSync(fileName);
            console.log(`✅ Sent to ${data.phone} by ${data.staff}`);
        }, 3000);
        
        res.json({ success: true });
    } catch (error) {
        console.error(error);
        res.json({ success: false });
    }
});

app.listen(3000, () => console.log("🚀 Server: http://localhost:3000"));