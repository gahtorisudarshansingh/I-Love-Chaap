# Switching things on

For live menu changes, first-order offers, delivery fees and order handling, use the [owner dashboard](https://gahtorisudarshansingh.github.io/I-Love-Chaap-Admin/). The [counter guide](https://github.com/gahtorisudarshansingh/I-Love-Chaap-Admin/blob/main/OWNER-GUIDE.md) covers sign-in and reports. These source files hold fallback or integration settings.

- `data/settings.js`: UPI ID, where orders arrive, the first-order offer, the delivery charge
- `data/menu.js`: dishes, prices, outlets, WhatsApp number

## 1. Paying by UPI

In `data/settings.js` put the shop's UPI ID between the quotes:

```js
upiId: 'yourshop@okaxis',
```

Better still, the whole text behind the shop's own payment QR. Scan the QR with Google Lens or any QR reader, copy the text, and paste it:

```js
upiId: 'upi://pay?pa=yourshop@okaxis&pn=I%20Love%20Chaap&mc=5812',
```

It has to be a **business account** (Google Pay for Business, PhonePe Business, Paytm for Business). Payment apps can refuse a payment that a website starts to a private person.

What a customer then sees after pressing "Pay":

- **Android:** the phone asks which of its payment apps to use, with the shop, the amount and the order number filled in.
- **iPhone:** iPhones have no such list, so the page shows one: Google Pay, PhonePe, Paytm, BHIM, CRED. The app used last time comes first.
- **Computer:** a QR code to scan.
- **Inside Instagram or Facebook:** those browsers do not open payment apps. The page says so and offers the UPI ID to copy, the QR code, and WhatsApp.

Back on the page the customer types the 12-digit number of the payment, or sends a screenshot on WhatsApp. If the phone has closed the page in the meantime, the order is still there for three hours.

**Try it once with a ₹1 payment on an Android phone and on an iPhone** before telling customers: a dish with the price 1 in the dashboard does it. Change it back afterwards.

**A page like this cannot see the bank account.** The counter compares the number with the payment before cooking. For automatic checking the shop needs a payment gateway account (Razorpay, PayU, Cashfree) and a small server.

## 2. Where orders arrive

New website orders appear in the dashboard as pending. Customers still press Send on WhatsApp and the shop verifies messages and payments. Status is available in the customer’s order history using a per-order receipt. Direct WhatsApp messages outside the website cannot be imported automatically.

### Optional extra notifications for paid orders

While `ordersTo` is empty, a customer who has paid is asked to send the order to the counter on WhatsApp as the last step. To let paid orders arrive by themselves, choose one:

### By e-mail, two minutes

```js
ordersTo: 'https://formsubmit.co/ajax/YOUR@EMAIL',
```

Place one test order. FormSubmit sends a confirmation link to that address; click it once. From then on every order arrives as an e-mail. (FormSubmit is a free outside service, so customers' names, numbers and addresses pass through it.)

### Into a Google Sheet, ten minutes

1. Create a new Google Sheet with the shop's Google account.
2. Extensions, Apps Script. Delete what is there and paste `setup/orders-to-sheet.gs`.
3. Deploy, New deployment, type **Web app**. Execute as: **Me**. Who has access: **Anyone**. Allow the permissions it asks for.
4. Copy the web app address into `ordersTo`.

Each paid order becomes a row, and an e-mail is sent to the owner of the sheet.

## 3. The first-order offer

The default offer takes 15% off the first order placed from a phone or computer, on the site and on WhatsApp alike. The offer is remembered on the customer's own device, so it is not tamper-proof: the order carries the phone number, and the counter can check whether that number has ordered before. `0` switches the offer off.

## 4. Google ratings

After an order the site keeps it under "Your orders". When the customer taps "I got my order", or answers "Did your order arrive?" 45 minutes later, it offers a link to the shop's Google page. Everyone gets the same link. The van, Mukhani and Vintage Carnival have no Google listing of their own yet, so their link goes to the Kusumkhera listing. Change the `review` lines in `data/menu.js` when they do.

## 5. Slow phones and slow internet

Nothing to set up. `js/pace.js` measures how fast files come in and how smoothly the phone draws:

- A dish has one second after the click to be ready. If it is, it falls. If not, its photograph is shown straight away.
- Below 125 KB a second (1 Mbit/s) the 3D is not fetched at all, and lighter copies of the photographs are used. Once the line is better, the 3D loads behind the photograph and the next dish falls again. 3D files that an earlier visit has left in the browser are used on a slow line too.
- A phone on which the falls stutter gets a coarser picture first, and photographs for a week if that is not enough. Phones that report 2 GB of memory or less, and data saver, always get photographs.

The three numbers are at the top of `js/pace.js` and in `PATIENCE` in `js/cover.js`.

Use the dashboard for new images. Only images added manually to the bundled seed menu need lighter copies in `assets/dishes/light/` (800 pixels on the long side) and `assets/dishes/tiny/` (56 pixels), with the same file name.

## 6. Updating the live site

The site is published with GitHub Pages at https://gahtorisudarshansingh.github.io/I-Love-Chaap/. Every change pushed to the `main` branch appears there a minute or two later. Change live prices in the owner dashboard. For the UPI ID, edit data/settings.js.

When the shop gets its own domain: Settings, Pages, Custom domain. Then change the address in the first lines of `index.html` as well.
