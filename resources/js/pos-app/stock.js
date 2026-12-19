/** Stock the phone can still sell: what the server said, less the sales it has not been sent yet. */
export function remainingStock({ availableStock, bundles, products }, waiting) {
    const stock = { ...availableStock };
    const tracked = new Set(products.filter((p) => p.track_stock !== false && !p.is_bundle).map((p) => p.id));
    const take = (id, quantity) => { stock[id] = Math.round((Number(stock[id] || 0) - quantity) * 10000) / 10000; };

    waiting.flatMap((sale) => sale.payload.items).forEach(({ product_id: id, quantity }) => {
        if (bundles[id]) bundles[id].forEach((part) => take(part.product_id, part.quantity * quantity));
        else if (tracked.has(id)) take(id, quantity);
    });

    // How many of each Bakul its items still allow (null = no limit), as StockLedger::saleableMap().
    Object.entries(bundles).forEach(([id, parts]) => {
        stock[id] = parts.length === 0 ? null
            : Math.min(...parts.map((p) => Math.floor(Math.max(0, Number(stock[p.product_id] || 0)) / Math.max(1, p.quantity))));
    });
    return stock;
}
