# Switching things on

Everything the shop may want to change is in two files. Open them in Notepad, change the text between the quotes, save.

- `data/settings.js`: UPI ID, where orders arrive, the first-order offer, the delivery charge
- `data/menu.js`: dishes, prices, outlets, WhatsApp number

## 1. Paying by UPI

In `data/settings.js` put the shop's UPI ID between the quotes:

```js
upiId: 'yourshop@okaxis',
```

The order page then shows a QR code and an "Open my UPI app" button with the exact amount and the order number filled in.

Use a business ID (Google Pay for Business, PhonePe Business, Paytm for Business). Some UPI apps refuse payments started from a website when the ID belongs to a private person.

**A page like this cannot see the bank account.** The customer types the 12-digit UPI reference after paying, and the counter compares it with the payment before cooking. For automatic checking the shop needs a payment gateway account (Razorpay, PayU, Cashfree) and a small server.

## 2. Where orders arrive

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

`firstOrderPercent: 15` takes 15% off the first order placed from a phone or computer, on the site and on WhatsApp alike. The offer is remembered on the customer's own device, so it is not tamper-proof: the order carries the phone number, and the counter can check whether that number has ordered before. `0` switches the offer off.

## 4. Google ratings

After an order the site keeps it under "Your orders". When the customer taps "I got my order", or answers "Did your order arrive?" 45 minutes later, it offers a link to the shop's Google page. Everyone gets the same link. The van, Mukhani and Vintage Carnival have no Google listing of their own yet, so their link goes to the Kusumkhera listing. Change the `review` lines in `data/menu.js` when they do.

## 5. Updating the live site

The site is published with GitHub Pages at https://gahtorisudarshansingh.github.io/I-Love-Chaap/. Every change pushed to the `main` branch appears there a minute or two later. The quickest way to change a price or add the UPI ID: open the file on github.com, press the pencil, edit, "Commit changes".

When the shop gets its own domain: Settings, Pages, Custom domain. Then change the address in the first lines of `index.html` as well.
