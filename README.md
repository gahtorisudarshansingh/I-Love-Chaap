# I Love Chaap, Haldwani

The website of [I Love Chaap](https://www.instagram.com/ilovechaaphaldwani/), soya chaap over live charcoal in Haldwani, Uttarakhand. 100% pure veg.

**Open it: [gahtorisudarshansingh.github.io/I-Love-Chaap](https://gahtorisudarshansingh.github.io/I-Love-Chaap/)**

![Chaap, gravy, a wok toss and a thali falling into place](preview/falls.webp)

- **The food falls in real 3D.** 35 dishes are models made in Blender: every piece tumbles, lands and settles, gravy pours, the wok is tossed. Change the flavour and the old one is flicked off the plate.
- **All 144 dishes have their own page** with a picture, portions and prices. Flick up or down for the next one.
- **Two ways to order:** pay by UPI, which opens the payment app on the phone with the amount filled in, or send the order on WhatsApp.
- **Configurable first-order discount** (initially 15%), taken off in the cart. After the food arrives the site offers a link to rate the shop on Google.
- **Quick on slow phones and slow internet:** a dish that cannot fall within a second of the click shows its photograph straight away. The falls come back by themselves when the line is good again.
- Works on phones, without 3D graphics, and with animations switched off. No framework, no build step, no tracking.

![Pages](preview/desktop.jpg)
![Menu, dish page, order and payment](preview/menu-and-order.jpg)
![On a phone](preview/phone.jpg)
![Paying on a phone: Android lists its payment apps, on an iPhone the page does](preview/payment.jpg)

## Look at it on your computer

Windows: double-click `start-website.bat` (needs [Node.js](https://nodejs.org)). Anywhere else: `node serve.mjs`, or any static web server. Opening `index.html` directly does not work, browsers block 3D files that way.

## Change something

Manage live dishes, photos, portions, categories, discounts, delivery charges and orders in the [owner dashboard](https://gahtorisudarshansingh.github.io/I-Love-Chaap-Admin/). See the [counter guide](https://github.com/gahtorisudarshansingh/I-Love-Chaap-Admin/blob/main/OWNER-GUIDE.md) for access, Excel reports and printing.

The [order service](https://github.com/gahtorisudarshansingh/I-Love-Chaap-Admin) stores the live menu and new orders. The last successful menu is cached for poor connections. The original 144 dishes in [data/menu.js](data/menu.js) provide an offline fallback. Outlets and the shop WhatsApp number are configured there too. **UPI payment is off until a UPI ID is filled in.** See [SETUP.md](SETUP.md).

Prices marked `app` in `data/menu.js` come from Swiggy or Zomato and may include their mark-up. Check them with the counter before going live.

## What is where

| | |
|---|---|
| `index.html`, `css/site.css` | the page and its looks |
| `js/main.js` | the pages along the counter: scrolling, tabs, flavours |
| `js/dish.js` | the page every dish has |
| `js/cover.js`, `js/pace.js`, `js/frame.js` | falling or photograph: how fast the line and the phone are, and where the pictures sit |
| `js/stage.js`, `js/shaders.js`, `js/shapes.js`, `js/looks.js` | the 3D stage: falls, lights, shadows, how shapes are stored, and which files each dish uses |
| `js/checkout.js`, `js/cart.js`, `js/orders.js`, `js/live.js` | order, payment, earlier orders, rating |
| `assets/scenes`, `assets/surfaces` | the 3D dishes: shapes, studio pictures, surface colours |
| `assets/dishes` | photographs |

## Photographs

Most dish photographs come from the shop's own image set: its delivery listings, Google page and reels. These stand in for dishes the shop has no picture of yet:

- [Soya Nugget](https://www.pexels.com/photo/5863613/) by Rachel Claire, Pexels licence
- [Achari Paneer Tikka](https://www.pexels.com/photo/29173105/) by Kunal Lakhotia, Pexels licence
- [Malai Paneer Roasted](https://www.pexels.com/photo/41839103/) by Suhas Hanjar, Pexels licence
- [Kurkure Momos](https://www.pexels.com/photo/28445592/) by Aperture Photography, Pexels licence
- [Soya Manchurian](https://www.pexels.com/photo/28674530/) by Kunal Lakhotia, Pexels licence
- [Veg Fried Rice](https://www.pexels.com/photo/7593230/) by Ahmad No More, Pexels licence
- [Veg Soya Biryani](https://www.pexels.com/photo/33430560/) by Anil Sharma, Pexels licence
- [Veg Soya Biryani with Raita](https://www.pexels.com/photo/37303308/) by Tharun Thejas, Pexels licence
- [Biryani Bowl](https://www.pexels.com/photo/15058968/) by Shameel mukkath, Pexels licence
- [Shahi Paneer](https://www.pexels.com/photo/12737805/) by dhiraj jain, Pexels licence
- [Kadai Paneer](https://www.pexels.com/photo/30858402/) by Anil Sharma, Pexels licence
- [Kali Mirch Paneer](https://www.pexels.com/photo/37303315/) by Tharun Thejas, Pexels licence
- [Dal Makhani](https://www.pexels.com/photo/28674561/) by Kunal Lakhotia, Pexels licence
- [Dal Tadka](https://www.pexels.com/photo/33430562/) by Anil Sharma, Pexels licence
- [Veg Thali](https://www.pexels.com/photo/33430559/) by Anil Sharma, Pexels licence
- [Shahi Thali](https://www.pexels.com/photo/39044714/) by Lalit Bali, Pexels licence
- [Veg Momo Combo](https://www.pexels.com/photo/33384415/) by Shyam Srivastava, Pexels licence
- [Chinese Combo](https://www.pexels.com/photo/28445828/) by Aperture Photography, Pexels licence
- [Paneer Chinese Combo](https://www.pexels.com/photo/29631468/) by Kunal Lakhotia, Pexels licence
- [Biryani Rice Bowl](https://www.pexels.com/photo/8846746/) by Saveurs Secretes, Pexels licence
- [Veg Rara Chaap](https://commons.wikimedia.org/wiki/File:Soya_Masala_Chops_with_Gravy.JPG) by Mdsmds0, CC BY-SA 4.0
- [Handi Paneer](https://commons.wikimedia.org/wiki/File:Shahi_paneer_with_lachha_parantha.jpg) by Sherlyn111, CC BY-SA 4.0
- [Matar Paneer](https://commons.wikimedia.org/wiki/File:Matar_Panir_mit_Chapati_-_Mutter_Paneer_with_chapati.jpg) by Sonja Pauen, CC BY 2.0 de
- [Matar Paneer Chawal](https://commons.wikimedia.org/wiki/File:Mattar_Panir_with_white_basmatic_rice_(2189940059).jpg) by Gordon Joly, CC BY-SA 2.0
- [Methi Paneer](https://www.flickr.com/photos/69346183@N04/50061540516) by sefracorrea, CC BY 2.0

## Software used

[three.js](https://threejs.org) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT). Lettering: Caprasimo, Archivo and Hind (SIL Open Font Licence).
