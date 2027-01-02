// Sample catalogue. Prices, weights and stock are examples: change them in the shop manager.
// Categories a new shop starts with. The shop manager can rename, reorder, hide and add them, and change the pictures.
// address | name | picture | tile colour, one of the seven in css/shop.css
export const CATS = `
rings|Rings|laurel-leaf-ring|c1
earrings|Earrings|pearl-jhumkas|c2
necklaces|Necklaces and pendants|pave-heart-pendant|c3
bracelets|Bracelets|evil-eye-bracelet|c4
bangles|Bangles and kada|antique-floral-kada|c5
anklets|Anklets|solitaire-drop-anklet|c6
nose-pins|Nose pins|pearl-nath|c1
toe-rings|Toe rings|green-leaf-toe-rings|c4
mangalsutra|Mangalsutra|infinity-mangalsutra|c5
mens|Men’s silver|black-stone-signet-ring|c7`.trim().split('\n').map(r => { const [id, name, img, hue] = r.split('|'); return { id, name, img: `img/${img}.webp`, hue, live: true }; });
// slug | name | category | grams | price in rupees, GST included | stone | finish | tags | stock | size | description
const ROWS = `
pave-solitaire-ring|Pavé solitaire ring|rings|3.2|1899|White zirconia|Rhodium|gift|6|12, 14, 17|A round centre stone lifted on six claws, with small stones running down both shoulders.
laurel-leaf-ring|Laurel leaf ring|rings|2.8|1699|White zirconia|Rhodium|new|8|12, 14, 17|Polished leaves and marquise stones climb the band and meet at a single round stone.
baguette-eternity-band|Baguette eternity band|rings|4.1|2599|White zirconia|Rhodium||4|12, 14, 17|Straight-cut stones set edge to edge all the way round.
blossom-studs|Blossom studs|earrings|2.6|1499|White zirconia|Rhodium|gift,new|12||Five petals around a round stone. Light enough for office and college.
pearl-jhumkas|Pearl jhumkas|earrings|8.5|3199|White zirconia and pearl beads|Oxidised|new|5||Domed jhumkas with granule work and a fringe of pearl beads.
double-row-hoops|Double row hoops|earrings|4.2|1999|White zirconia|Rhodium||9||Snug hoops with two rows of stones on the outside edge.
star-hoops-and-stud|Star hoops and stud|earrings|5.1|2199|White zirconia|Rhodium|gift,new|7||Plain hoops with hanging stars, plus one stone-set star stud for a second piercing.
open-heart-pendant|Open heart pendant|necklaces|4.4|2299|White zirconia|Rhodium|gift|8|18 inch chain|An open heart, half stone-set and half polished, holding one round stone.
pave-heart-pendant|Pavé heart pendant|necklaces|4.2|2199|White zirconia|Rhodium|gift,new|10|18 inch chain|A clean heart outline, stone-set all the way round.
moon-and-star-pendant|Moon and star pendant|necklaces|4.6|2399|White zirconia|Rhodium||6|18 inch chain|A stone-set crescent with a small star hanging inside it.
teardrop-pendant-set|Teardrop pendant set|necklaces|7.8|3799|White zirconia|Rhodium|gift,new|5|18 inch chain|A teardrop pendant with matching earrings, each with a flower at the centre.
pear-drop-tennis-necklace|Pear drop tennis necklace|necklaces|16.5|7099|White zirconia|Rhodium||2|16 inch|A line of round stones that grows towards one large pear-shaped drop.
classic-tennis-bracelet|Classic tennis bracelet|bracelets|9.5|4299|White zirconia|Rhodium||4|7 inch|Round stones in a single unbroken line.
infinity-bracelet|Infinity bracelet|bracelets|4|1999|White zirconia|Rhodium|gift|9|Adjustable, 6 to 7.5 inch|A stone-set infinity sign on a fine chain.
evil-eye-bracelet|Evil eye bracelet|bracelets|4.8|2199|Blue enamel and white zirconia|Rhodium|new|11|Adjustable, 6 to 7.5 inch|A blue enamel eye framed in stones, with four single stones along the chain.
mixed-bangle-trio|Mixed bangle trio|bangles|24|6299|No stone|Polished||3|2.4, 2.6, 2.8|Three slim bangles to stack: one plain, one twisted, one hammered.
pear-tip-open-cuff|Pear tip open cuff|bangles|18.5|5299|White zirconia|Rhodium||3|Adjustable|An open cuff that ends in two pear-shaped stones.
antique-floral-kada|Antique floral kada|bangles|28|7399|No stone|Oxidised|new|2|2.4, 2.6, 2.8|Flower motifs and rope borders on a dark oxidised ground.
ghungroo-payal|Ghungroo payal|anklets|22|5199|No stone|Polished|new|6|10 inch, pair|A pair of linked payal with a full row of bells.
star-station-anklet|Star station anklet|anklets|5.5|2099|Blue stone|Rhodium||7|Adjustable, 9 to 10.5 inch|Stars and pale blue stones spaced along a fine chain. Sold as one anklet.
solitaire-drop-anklet|Solitaire drop anklet|anklets|4.6|1899|White zirconia|Rhodium|new|12|Adjustable, 9 to 10.5 inch|Nine small stones hang from a light chain. Sold as one anklet.
pear-drop-layered-anklet|Pear drop layered anklet|anklets|7.2|2799|White zirconia|Rhodium||5|Adjustable, 9 to 10.5 inch|A beaded chain and a fine chain with pear-shaped drops. Sold as one anklet.
solitaire-nose-pin|Solitaire nose pin|nose-pins|0.4|499|White zirconia|Rhodium||20|L-shaped pin|One bright round stone on a bent pin.
red-stone-flower-nose-pin|Red stone flower nose pin|nose-pins|0.6|499|Red stone and white zirconia|Rhodium||14|L-shaped pin|Six white stones around a red centre.
pearl-nath|Pearl nath|nose-pins|2.4|1299|Pearl beads and white zirconia|Rhodium|new|6|For pierced nose|A hoop nath with stones, pearl beads and a small hanging fringe.
daisy-toe-rings|Daisy toe rings|toe-rings|2.2|899|White zirconia|Polished||15|Adjustable, pair|A pair of open bands topped with a daisy.
beaded-antique-toe-rings|Beaded antique toe rings|toe-rings|2.6|899|No stone|Oxidised||13|Adjustable, pair|Rows of silver beads on a dark band. Sold as a pair.
green-leaf-toe-rings|Green leaf toe rings|toe-rings|2.3|899|Green stone|Rhodium|new|10|Adjustable, pair|A green marquise stone between small silver leaves. Sold as a pair.
infinity-mangalsutra|Infinity mangalsutra|mangalsutra|4.3|2199|White zirconia|Rhodium|gift,new|9|18 inch|Black beads meeting at a stone-set infinity sign.
trio-stone-mangalsutra|Trio stone mangalsutra|mangalsutra|5.2|2499|White zirconia|Rhodium||6|18 inch|Three round stones and a pear drop on a black bead chain.
leaf-garland-mangalsutra|Leaf garland mangalsutra|mangalsutra|5.6|2799|Red stone and white zirconia|Rhodium||5|18 inch|A garland of leaf-shaped stones with one red drop.
mangalsutra-bracelet|Mangalsutra bracelet|mangalsutra|4.6|2299|White zirconia|Rhodium|new|8|Adjustable, 6 to 7.5 inch|Black beads and five round stones, worn on the wrist.
black-stone-signet-ring|Black stone signet ring|mens|8.4|2999|Black stone|Polished|new|6|19, 22, 25|A heavy band with a flat black stone.
bold-link-chain|Bold link chain|mens|38|8899|No stone|Polished||3|20 inch|Thick interlocked links with a full polish.
ball-end-kada|Ball end kada|mens|32|7599|No stone|Polished||4|2.8, 2.10|A solid open kada with rope coils and round ends.`;
// What each piece suits. The manager can change these with tick boxes.
const WEAR = {
  work: 'blossom-studs laurel-leaf-ring open-heart-pendant infinity-bracelet double-row-hoops solitaire-nose-pin mangalsutra-bracelet',
  daily: 'star-hoops-and-stud moon-and-star-pendant star-station-anklet solitaire-drop-anklet evil-eye-bracelet daisy-toe-rings infinity-mangalsutra pave-heart-pendant',
  party: 'pave-solitaire-ring baguette-eternity-band teardrop-pendant-set pear-drop-tennis-necklace classic-tennis-bracelet pear-tip-open-cuff pear-drop-layered-anklet double-row-hoops',
  festive: 'pearl-jhumkas antique-floral-kada mixed-bangle-trio ghungroo-payal pearl-nath green-leaf-toe-rings beaded-antique-toe-rings leaf-garland-mangalsutra trio-stone-mangalsutra red-stone-flower-nose-pin',
};
export const PRODUCTS = ROWS.trim().split('\n').map((r, i) => {
  const [slug, name, cat, w, m, stone, finish, tags, stock, size, desc] = r.split('|');
  return { sku: 'A925-' + String(i + 101), slug, name, cat, price: +m, weight: +w, stone, finish, tags: [...(tags ? tags.split(',') : []), ...Object.keys(WEAR).filter(k => WEAR[k].split(' ').includes(slug))], spin: slug === 'pave-solitaire-ring' ? 'img/spin-ring.webp' : '', stock: +stock, size, desc, img: 'img/' + slug + '.webp', live: true };
});
export const SETTINGS = {
  theme: 'light', gst: 3, codLimit: 50000, holdMin: 30, shipFee: 79, freeAbove: 1499,
  seasonTitle: 'Valentine’s gifts', seasonTag: 'gift',
  legalName: 'Ajay Jewellers', address: 'Ranchi, Jharkhand', phone: '', whatsapp: '', email: '', gstin: '', officer: '', origin: 'India',
};
