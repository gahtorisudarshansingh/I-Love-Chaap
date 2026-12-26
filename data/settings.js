// The few things the shop may want to change. Everything here is public: visitors can read it.

export const SETTINGS = {
  // Paying on the site. Put the shop's UPI ID between the quotes, for example 'yourshop@okaxis'.
  // A business ID (Google Pay for Business, PhonePe Business, Paytm for Business) works best.
  // While this is empty nobody can pay on the site, and orders go through WhatsApp.
  upiId: '',
  upiName: 'I Love Chaap',

  // Where orders placed on the site are sent. Either an e-mail:
  //   'https://formsubmit.co/ajax/YOUR@EMAIL'
  // or the Google Sheet script described in SETUP.md. While this is empty, the last step of a paid
  // order asks the customer to send it to the counter on WhatsApp.
  ordersTo: '',

  firstOrderPercent: 15,   // off a customer's first order, taken off by itself. 0 switches the offer off
  deliveryFee: null,       // rupees added to delivery orders. null: the counter decides and tells the customer
};
