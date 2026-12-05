// Platform registry.
// mode 'api'      -> the app posts/ends listings and handles messages itself.
// mode 'assisted' -> no public API: the app formats the listing, opens the post page,
//                    and you paste back the live URL so it's tracked.
const ebay = require('./ebay');
const craigslist = require('./email');

const assisted = (id, name, postUrl) => ({ id, name, mode: 'assisted', postUrl, messaging: false, enabled: () => true });

const platforms = [
  ebay,
  craigslist,
  assisted('facebook', 'Facebook Marketplace', 'https://www.facebook.com/marketplace/create/item'),
  assisted('offerup', 'OfferUp', 'https://offerup.com/post'),
  assisted('mercari', 'Mercari', 'https://www.mercari.com/sell/'),
  assisted('nextdoor', 'Nextdoor', 'https://nextdoor.com/for_sale_and_free/'),
];

const byId = Object.fromEntries(platforms.map((p) => [p.id, p]));
module.exports = { platforms, byId };
