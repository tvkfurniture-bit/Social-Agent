/** BrandContext.gs - builds one brand's knowledge pack from that brand's own database. */
function allRows_(table, brandId) {
  var out = [], page = 1, res;
  do {
    res = dbList(table, { brandId: brandId, page: page++, pageSize: CONFIG.PAGE_SIZE_MAX });
    out = out.concat(res.items);
  } while (res.hasMore);
  return out;
}

function buildBrandContext_(brandId) {
  var brand = dbGet('Brands', brandId);
  if (brand.status === 'PAUSED' || brand.status === 'ARCHIVED') throw appError_('BRAND_PAUSED', 'Brand is not active.');
  var identity = allRows_('Brand_Identity', brandId).sort(function (a, b) { return b.version - a.version; })[0];
  var products = allRows_('Products_Services', brandId).filter(function (p) { return p.status === 'ACTIVE'; });
  if (!identity || !products.length) {
    throw appError_('KNOWLEDGE_MISSING', 'Add brand identity and at least one active product first.');
  }
  return {
    brand: brand.name,
    positioning: identity.positioning, voice: identity.voice, languages: identity.languages,
    audiences: allRows_('Target_Audiences', brandId).map(function (a) {
      return { name: a.name, needs: a.pain_points, region: a.region };
    }),
    products: products.map(function (p) {
      return { id: p.product_id, name: p.name, description: p.description, price: p.price_text, url: p.url };
    }),
    rules: allRows_('Brand_Guidelines', brandId).map(function (r) {
      return { type: r.rule_type, value: r.value, severity: r.severity };
    }),
    knowledge: allRows_('Brand_Knowledge', brandId).map(function (k) {
      return { kind: k.kind, title: k.title, content: k.content };
    })
  };
}

function packText_(context) {
  var text = JSON.stringify(context);
  if (text.length > 20000) throw appError_('KNOWLEDGE_MISSING', 'Brand knowledge is too long. Shorten it.');
  return text;
}
