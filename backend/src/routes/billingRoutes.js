const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const prisma = require('../utils/prismaClient');

const router = express.Router();



router.post('/', authenticateToken, async (req, res) => {
    const { shopId, customerId, customerName, customerMobile, paymentMode, items } = req.body || {};

    console.log("Create Bill Payload:", JSON.stringify(req.body, null, 2));

    if (!shopId || !items || items.length === 0) {
        return res.status(400).json({ error: "Missing required fields or empty items" });
    }

    try {

        const shop = await prisma.shop.findUnique({ where: { id: shopId } });
        if (!shop) {
            console.error(`Shop not found: ${shopId}`);
            return res.status(404).json({ error: "Shop not found" });
        }


        if (customerId) {
            const customer = await prisma.customer.findUnique({ where: { id: customerId } });
            if (!customer) {
                console.error(`Customer not found: ${customerId}`);



                return res.status(400).json({ error: `Customer with ID ${customerId} not found` });
            }
        }

        const result = await prisma.$transaction(async (tx) => {
            let subTotal = 0;
            let totalTax = 0;
            let grandTotal = 0;
            let totalCgst = 0;
            let totalSgst = 0;
            let totalIgst = 0;

            const productIds = [...new Set(items.map(i => i.productId))];
            const products = await tx.product.findMany({
                where: { id: { in: productIds } }
            });
            const productMap = new Map(products.map(p => [p.id, p]));

            const billItemsData = [];
            const stockDecrements = new Map();

            for (const item of items) {
                const product = productMap.get(item.productId);
                if (!product) throw new Error(`Product ${item.productId} not found`);

                const qty = Number(item.quantity);
                if (isNaN(qty) || qty <= 0) throw new Error(`Invalid quantity for product ${product.name}`);

                const alreadyAllocated = stockDecrements.get(item.productId) || 0;
                if (product.stock - alreadyAllocated < qty) {
                    throw new Error(`Insufficient stock for ${product.name}. Available: ${product.stock - alreadyAllocated}, Requested: ${qty}`);
                }
                stockDecrements.set(item.productId, alreadyAllocated + qty);

                const price = Number(item.price);
                const itemGstRate = item.taxRate !== undefined && item.taxRate !== null
                    ? Number(item.taxRate)
                    : (product.gstRate !== undefined && product.gstRate !== null ? Number(product.gstRate) : 18);
                const taxRate = itemGstRate / 100;

                const itemBaseTotal = price * qty;
                const itemTax = itemBaseTotal * taxRate;
                const itemTotal = itemBaseTotal + itemTax;

                const cgst = itemTax / 2;
                const sgst = itemTax / 2;
                const igst = 0;

                subTotal += itemBaseTotal;
                totalTax += itemTax;
                totalCgst += cgst;
                totalSgst += sgst;
                totalIgst += igst;
                grandTotal += itemTotal;

                billItemsData.push({
                    productId: item.productId,
                    quantity: qty,
                    price: price,
                    taxAmount: itemTax,
                    gstRate: itemGstRate
                });
            }

            await Promise.all(
                Array.from(stockDecrements.entries()).map(([productId, dec]) =>
                    tx.product.update({
                        where: { id: productId },
                        data: { stock: { decrement: dec } }
                    })
                )
            );

            const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
            const count = await tx.bill.count({ where: { shopId } });
            const billNumber = `INV-${shopStr(shopId)}-${dateStr}-${String(count + 1).padStart(4, '0')}`;

            function shopStr(id) {
                return id ? id.slice(-4).toUpperCase() : 'SHOP';
            }

            const billData = {
                shopId,
                billNumber,
                customerName: customerName || "Walk-in Customer",
                customerMobile: customerMobile || "",
                paymentMode: paymentMode || 'CASH',
                status: 'PAID',
                subTotal,
                taxAmount: totalTax,
                cgst: totalCgst,
                sgst: totalSgst,
                igst: totalIgst,
                grandTotal: grandTotal,
                totalAmount: grandTotal,
                items: {
                    create: billItemsData
                }
            };

            if (customerId) {
                billData.customerId = customerId;
            }

            const bill = await tx.bill.create({
                data: billData,
                include: {
                    items: {
                        include: {
                            product: true
                        }
                    }
                }
            });

            await tx.auditLog.create({
                data: {
                    table_name: 'Bill',
                    action: 'INSERT',
                    user_id: req.user.userId || req.user.id,
                    record_id: bill.id,
                    new_values: {
                        id: bill.id,
                        billNumber: bill.billNumber,
                        customerName: bill.customerName,
                        customerMobile: bill.customerMobile,
                        paymentMode: bill.paymentMode,
                        grandTotal: bill.grandTotal,
                        status: bill.status
                    }
                }
            });

            return bill;
        });

        res.status(201).json(result);
    } catch (error) {
        console.error("Create Bill Internal Error:", error);
        res.status(500).json({ error: error.message, stack: process.env.NODE_ENV === 'development' ? error.stack : undefined });
    }
});


router.post('/:id/cancel', authenticateToken, async (req, res) => {
    const { id } = req.params;

    try {
        const result = await prisma.$transaction(async (tx) => {
            const bill = await tx.bill.findUnique({
                where: { id },
                include: { items: true }
            });

            if (!bill) throw new Error("Bill not found");
            if (bill.status === 'CANCELLED') throw new Error("Bill already cancelled");

            await Promise.all(
                bill.items.map((item) =>
                    tx.product.update({
                        where: { id: item.productId },
                        data: { stock: { increment: item.quantity } }
                    })
                )
            );

            const updatedBill = await tx.bill.update({
                where: { id },
                data: { status: 'CANCELLED' }
            });

            await tx.auditLog.create({
                data: {
                    table_name: 'Bill',
                    action: 'UPDATE',
                    user_id: req.user.userId || req.user.id,
                    record_id: id,
                    old_values: {
                        id: bill.id,
                        billNumber: bill.billNumber,
                        customerName: bill.customerName,
                        paymentMode: bill.paymentMode,
                        grandTotal: bill.grandTotal,
                        status: bill.status
                    },
                    new_values: {
                        id: updatedBill.id,
                        billNumber: updatedBill.billNumber,
                        customerName: updatedBill.customerName,
                        paymentMode: updatedBill.paymentMode,
                        grandTotal: updatedBill.grandTotal,
                        status: updatedBill.status
                    }
                }
            });

            return updatedBill;
        });

        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.get('/', authenticateToken, async (req, res) => {
    const { shopId, search, startDate, endDate, paymentMode } = req.query;


    const where = { shopId };

    if (search) {
        where.OR = [
            { billNumber: { contains: search, mode: 'insensitive' } },
            { customerName: { contains: search, mode: 'insensitive' } },
            { customerMobile: { contains: search, mode: 'insensitive' } }
        ];
    }

    if (startDate && startDate !== 'undefined') {
        const start = new Date(startDate);
        if (!isNaN(start.getTime())) {
            where.createdAt = { ...where.createdAt, gte: start };
        }
    }

    if (endDate && endDate !== 'undefined') {
        const end = new Date(endDate);
        if (!isNaN(end.getTime())) {
            where.createdAt = { ...where.createdAt, lte: end };
        }
    }

    if (paymentMode && paymentMode !== 'all' && paymentMode !== 'ALL') {
        const modeMap = {
            'cash': 'CASH',
            'card': 'NET_BANKING',
            'mobile': 'UPI',
            'other': 'CASH'
        };
        where.paymentMode = modeMap[paymentMode.toLowerCase()] || paymentMode.toUpperCase();
    }

    try {
        const bills = await prisma.bill.findMany({
            where,
            include: {
                items: {
                    include: { product: { select: { name: true, gstRate: true } } }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: 50
        });
        res.json(bills);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.get('/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const bill = await prisma.bill.findUnique({
            where: { id },
            include: { items: { include: { product: true } } }
        });
        if (!bill) return res.status(404).json({ error: "Bill not found" });
        res.json(bill);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
