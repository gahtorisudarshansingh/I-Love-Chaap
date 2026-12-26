// Receives the orders placed on the website: writes each one into this Google Sheet and e-mails the shop.
// How to install it: see SETUP.md, "Where orders arrive".

const SHOP_EMAIL = '';   // who gets the e-mail. Empty: the Google account this sheet belongs to

const COLUMNS = ['Received', 'Order', 'Paid', 'UPI reference', 'Payment checked?', 'How', 'Counter', 'Name', 'Phone', 'Address', 'Dishes', 'Note', 'Offer'];

function doPost(event) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const order = JSON.parse(event.postData.contents);
    const book = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = book.getSheetByName('Orders');
    if (!sheet) {
      sheet = book.insertSheet('Orders');
      sheet.appendRow(COLUMNS);
      sheet.setFrozenRows(1);
    }
    const dishes = order.lines.map((line) => `${line.quantity} x ${line.name} (${line.label})`).join('\n');
    const offer = order.discount ? `First order ${order.percent}%: -${order.discount}` : '';
    const row = [new Date(), order.id, order.total, order.reference, '', order.mode, order.outlet, order.name, order.phone, order.address, dishes, order.note, offer];
    sheet.appendRow(row.map(asText));
    MailApp.sendEmail(SHOP_EMAIL || Session.getEffectiveUser().getEmail(), `Order ${order.id}, Rs ${order.total} paid by UPI`, order.text);
    return answer({ ok: true });
  } catch (error) {
    return answer({ ok: false, error: String(error) });
  } finally {
    lock.releaseLock();
  }
}

// What a customer types is stored as text, never as a formula.
function asText(value) {
  return typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function answer(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
