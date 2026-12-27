export const APP_VERSION = '1.0.0';

export const CATEGORIES = [
  { id: 'hortifruti', label: 'Hortifruti', icon: 'leaf', color: '#16A34A', keywords: ['banana', 'maçã', 'tomate', 'cebola', 'alface', 'batata', 'cenoura', 'laranja', 'limão', 'uva', 'mamão', 'abacaxi', 'fruta', 'verdura', 'legume', 'alho', 'abacate', 'morango'] },
  { id: 'acougue', label: 'Açougue', icon: 'flame', color: '#DC2626', keywords: ['carne', 'frango', 'peito', 'alcatra', 'patinho', 'acém', 'linguiça', 'bacon', 'peixe', 'filé', 'costela', 'bovino', 'suíno', 'pernil', 'salsicha'] },
  { id: 'padaria', label: 'Padaria', icon: 'wheat', color: '#D97706', keywords: ['pão', 'bolo', 'torrada', 'biscoito', 'bolacha', 'pao', 'croissant', 'sonho', 'brioche', 'torta', 'panetone'] },
  { id: 'laticinios', label: 'Laticínios', icon: 'droplet', color: '#0284C7', keywords: ['leite', 'queijo', 'manteiga', 'margarina', 'iogurte', 'requeijão', 'creme de leite', 'leite condensado', 'mussarela', 'prato', 'nata', 'ovo', 'ovos'] },
  { id: 'mercearia', label: 'Mercearia', icon: 'package', color: '#B45309', keywords: ['arroz', 'feijão', 'macarrão', 'óleo', 'azeite', 'açúcar', 'sal', 'café', 'farinha', 'molho', 'extrato', 'milho', 'ervilha', 'atum', 'sardinha', 'aveia', 'granola', 'achocolatado', 'tempero'] },
  { id: 'bebidas', label: 'Bebidas', icon: 'cup-soda', color: '#0EA5E9', keywords: ['água', 'refrigerante', 'suco', 'cerveja', 'vinho', 'chá', 'energético', 'coca', 'guaraná', 'isotônico', 'kombucha'] },
  { id: 'congelados', label: 'Congelados', icon: 'snowflake', color: '#2563EB', keywords: ['sorvete', 'pizza', 'lasanha', 'nuggets', 'hambúrguer', 'polpa', 'açaí', 'batata congelada', 'pão de queijo'] },
  { id: 'limpeza', label: 'Limpeza', icon: 'spray-can', color: '#0D9488', keywords: ['detergente', 'sabão', 'amaciante', 'desinfetante', 'água sanitária', 'esponja', 'alvejante', 'multiuso', 'limpa vidro', 'saco de lixo', 'pano', 'lava roupas'] },
  { id: 'higiene', label: 'Higiene', icon: 'heart', color: '#E11D48', keywords: ['sabonete', 'shampoo', 'condicionador', 'creme dental', 'pasta de dente', 'escova', 'desodorante', 'papel higiênico', 'absorvente', 'fralda', 'fio dental', 'lenço'] },
  { id: 'outros', label: 'Outros', icon: 'box', color: '#64748B', keywords: [] },
];

export const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz'];

export const SORT_OPTIONS = [
  { id: 'recent', label: 'Mais recentes' },
  { id: 'pending-first', label: 'Pendentes primeiro' },
  { id: 'price-asc', label: 'Menor preço' },
  { id: 'price-desc', label: 'Maior preço' },
  { id: 'alpha-asc', label: 'Ordem alfabética (A-Z)' },
  { id: 'qty-desc', label: 'Maior quantidade' },
];

export const ACCENT_PRESETS = [
  { id: 'emerald', name: 'Esmeralda', hex: '#059669', darkHex: '#10B981' },
  { id: 'ocean', name: 'Oceano', hex: '#0284C7', darkHex: '#38BDF8' },
  { id: 'terracotta', name: 'Terracota', hex: '#EA580C', darkHex: '#FB923C' },
  { id: 'teal', name: 'Turquesa', hex: '#0D9488', darkHex: '#2DD4BF' },
  { id: 'crimson', name: 'Carmesim', hex: '#DC2626', darkHex: '#F87171' },
  { id: 'amber', name: 'Âmbar', hex: '#B45309', darkHex: '#F59E0B' },
];

// Official SEFAZ NFC-e portals indexed by 2-digit IBGE UF code from the 44-digit access key
export const SEFAZ_UF_PORTALS = {
  '11': { uf: 'RO', name: 'Rondônia', url: 'https://www.nfce.sefin.ro.gov.br/consultanfce/consulta.jsp' },
  '12': { uf: 'AC', name: 'Acre', url: 'https://www.sefaznet.ac.gov.br/nfce/consulta' },
  '13': { uf: 'AM', name: 'Amazonas', url: 'https://sistemas.sefaz.am.gov.br/nfceweb/formConsulta.do' },
  '14': { uf: 'RR', name: 'Roraima', url: 'https://www.sefaz.rr.gov.br/nfce/servlet/wp_consulta_nfce' },
  '15': { uf: 'PA', name: 'Pará', url: 'https://appnfc.sefa.pa.gov.br/portal/view/consultas/nfce/consultanfce.seam' },
  '16': { uf: 'AP', name: 'Amapá', url: 'https://www.sefaz.ap.gov.br/sate/seg/SEGf_AcessarFuncao.jsp?cdFuncao=FIS_1261' },
  '17': { uf: 'TO', name: 'Tocantins', url: 'https://apps.sefaz.to.gov.br/portal-nfce/consultarNFCe.jsf' },
  '21': { uf: 'MA', name: 'Maranhão', url: 'https://www.nfce.sefaz.ma.gov.br/portal/consultarNFCe.jsp' },
  '22': { uf: 'PI', name: 'Piauí', url: 'https://www.sefaz.pi.gov.br/nfce/consulta' },
  '23': { uf: 'CE', name: 'Ceará', url: 'https://nfce.sefaz.ce.gov.br/pages/consultaNota.jsf' },
  '24': { uf: 'RN', name: 'Rio Grande do Norte', url: 'https://nfce.set.rn.gov.br/portalDFE/NFCe/ConsultaNFCe.aspx' },
  '25': { uf: 'PB', name: 'Paraíba', url: 'https://www.sefaz.pb.gov.br/nfce' },
  '26': { uf: 'PE', name: 'Pernambuco', url: 'https://nfce.sefaz.pe.gov.br/nfce/consulta' },
  '27': { uf: 'AL', name: 'Alagoas', url: 'https://nfce.sefaz.al.gov.br/consultaNFCe.htm' },
  '28': { uf: 'SE', name: 'Sergipe', url: 'https://www.nfce.se.gov.br/portal/consultarNFCe.jsp' },
  '29': { uf: 'BA', name: 'Bahia', url: 'https://nfe.sefaz.ba.gov.br/servicos/nfce/default.aspx' },
  '31': { uf: 'MG', name: 'Minas Gerais', url: 'https://portalsped.fazenda.mg.gov.br/portalnfce' },
  '32': { uf: 'ES', name: 'Espírito Santo', url: 'https://app.sefaz.es.gov.br/ConsultaNFCe/' },
  '33': { uf: 'RJ', name: 'Rio de Janeiro', url: 'https://consultadfe.fazenda.rj.gov.br/consultaNFCe/paginas/consultaChaveAcesso.faces' },
  '35': { uf: 'SP', name: 'São Paulo', url: 'https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaPublica.aspx' },
  '41': { uf: 'PR', name: 'Paraná', url: 'https://www.fazenda.pr.gov.br/nfce/consulta' },
  '42': { uf: 'SC', name: 'Santa Catarina', url: 'https://sat.sef.sc.gov.br/nfce/consulta' },
  '43': { uf: 'RS', name: 'Rio Grande do Sul', url: 'https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx' },
  '50': { uf: 'MS', name: 'Mato Grosso do Sul', url: 'https://www.dfe.ms.gov.br/nfce/consulta/' },
  '51': { uf: 'MT', name: 'Mato Grosso', url: 'https://www.sefaz.mt.gov.br/nfce/consultanfce' },
  '52': { uf: 'GO', name: 'Goiás', url: 'https://nfeweb.sefaz.go.gov.br/nfeweb/sites/nfce/danfeNFCe' },
  '53': { uf: 'DF', name: 'Distrito Federal', url: 'https://www.fazenda.df.gov.br/nfce/consulta' },
};

export function getCategoryById(id) {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
}

export function inferCategoryFromText(text = '') {
  const lower = text.toLowerCase();
  for (const cat of CATEGORIES) {
    if (cat.keywords.some((kw) => lower.includes(kw))) {
      return cat.id;
    }
  }
  return 'outros';
}

export function createSampleState() {
  const now = Date.now();
  const day = 86400000;
  return {
    storeName: 'Supermercado Bom Preço',
    budget: 280,
    listItems: [
      { id: 'list-1', name: 'Arroz Tipo 1 5kg', quantity: 1, unit: 'pct', price: 29.9, category: 'mercearia', ean: '7896006711117', bought: true, createdAt: now - 3600000 },
      { id: 'list-2', name: 'Feijão Carioca 1kg', quantity: 2, unit: 'pct', price: 8.49, category: 'mercearia', ean: '7896006744115', bought: true, createdAt: now - 3500000 },
      { id: 'list-3', name: 'Leite Integral 1L', quantity: 4, unit: 'L', price: 5.29, category: 'laticinios', ean: '7891025101604', bought: true, createdAt: now - 3400000 },
      { id: 'list-4', name: 'Café Torrado e Moído 500g', quantity: 1, unit: 'pct', price: null, category: 'mercearia', ean: '7896089011357', bought: true, createdAt: now - 3300000 },
      { id: 'list-5', name: 'Peito de Frango 1kg', quantity: 1, unit: 'kg', price: 21.9, category: 'acougue', ean: '', bought: false, createdAt: now - 3200000 },
      { id: 'list-6', name: 'Banana Prata', quantity: 1.5, unit: 'kg', price: 7.9, category: 'hortifruti', ean: '', bought: false, createdAt: now - 3100000 },
      { id: 'list-7', name: 'Detergente Neutro 500ml', quantity: 2, unit: 'un', price: 2.69, category: 'limpeza', ean: '7891024131503', bought: false, createdAt: now - 3000000 },
    ],
    cartItems: [
      { id: 'cart-1', name: 'Arroz Tipo 1 5kg', quantity: 1, unit: 'pct', price: 31.9, pricePending: false, estimatedPrice: null, category: 'mercearia', ean: '7896006711117', listItemId: 'list-1', createdAt: now - 900000 },
      { id: 'cart-2', name: 'Feijão Carioca 1kg', quantity: 2, unit: 'pct', price: 7.89, pricePending: false, estimatedPrice: null, category: 'mercearia', ean: '7896006744115', listItemId: 'list-2', createdAt: now - 800000 },
      { id: 'cart-3', name: 'Leite Integral 1L', quantity: 4, unit: 'L', price: 5.49, pricePending: false, estimatedPrice: null, category: 'laticinios', ean: '7891025101604', listItemId: 'list-3', createdAt: now - 700000 },
      { id: 'cart-4', name: 'Café Torrado e Moído 500g', quantity: 1, unit: 'pct', price: null, pricePending: true, estimatedPrice: 18.9, category: 'mercearia', ean: '7896089011357', listItemId: 'list-4', createdAt: now - 600000 },
      { id: 'cart-5', name: 'Azeite Extra Virgem 500ml', quantity: 1, unit: 'un', price: null, pricePending: true, estimatedPrice: 38.5, category: 'mercearia', ean: '', listItemId: null, createdAt: now - 500000 },
    ],
    history: [
      {
        id: 'hist-1',
        date: new Date(now - 35 * day).toISOString(),
        storeName: 'Atacadão Centro',
        budget: 300,
        total: 248.6,
        items: [
          { name: 'Arroz Tipo 1 5kg', quantity: 1, unit: 'pct', price: 27.5, category: 'mercearia', ean: '7896006711117' },
          { name: 'Feijão Carioca 1kg', quantity: 2, unit: 'pct', price: 8.9, category: 'mercearia', ean: '7896006744115' },
          { name: 'Leite Integral 1L', quantity: 6, unit: 'L', price: 4.99, category: 'laticinios', ean: '7891025101604' },
          { name: 'Café Torrado e Moído 500g', quantity: 1, unit: 'pct', price: 17.5, category: 'mercearia', ean: '7896089011357' },
          { name: 'Azeite Extra Virgem 500ml', quantity: 1, unit: 'un', price: 36.9, category: 'mercearia', ean: '' },
          { name: 'Peito de Frango 1kg', quantity: 2, unit: 'kg', price: 19.9, category: 'acougue', ean: '' },
          { name: 'Sabão Líquido 3L', quantity: 1, unit: 'un', price: 34.9, category: 'limpeza', ean: '' },
          { name: 'Hortifruti Variado', quantity: 1, unit: 'un', price: 44.16, category: 'hortifruti', ean: '' },
        ],
      },
      {
        id: 'hist-2',
        date: new Date(now - 21 * day).toISOString(),
        storeName: 'Supermercado Bom Preço',
        budget: 260,
        total: 215.4,
        items: [
          { name: 'Arroz Tipo 1 5kg', quantity: 1, unit: 'pct', price: 28.9, category: 'mercearia', ean: '7896006711117' },
          { name: 'Feijão Carioca 1kg', quantity: 2, unit: 'pct', price: 8.69, category: 'mercearia', ean: '7896006744115' },
          { name: 'Leite Integral 1L', quantity: 4, unit: 'L', price: 5.19, category: 'laticinios', ean: '7891025101604' },
          { name: 'Café Torrado e Moído 500g', quantity: 1, unit: 'pct', price: 18.9, category: 'mercearia', ean: '7896089011357' },
          { name: 'Azeite Extra Virgem 500ml', quantity: 1, unit: 'un', price: 38.5, category: 'mercearia', ean: '' },
          { name: 'Queijo Mussarela 500g', quantity: 1, unit: 'pct', price: 24.9, category: 'laticinios', ean: '' },
          { name: 'Papel Higiênico 12 rolos', quantity: 1, unit: 'pct', price: 22.9, category: 'higiene', ean: '' },
          { name: 'Pão Francês e Frios', quantity: 1, unit: 'un', price: 43.26, category: 'padaria', ean: '' },
        ],
      },
      {
        id: 'hist-3',
        date: new Date(now - 9 * day).toISOString(),
        storeName: 'Assaí Atacadista',
        budget: 280,
        total: 267.9,
        items: [
          { name: 'Arroz Tipo 1 5kg', quantity: 1, unit: 'pct', price: 29.4, category: 'mercearia', ean: '7896006711117' },
          { name: 'Feijão Carioca 1kg', quantity: 2, unit: 'pct', price: 8.49, category: 'mercearia', ean: '7896006744115' },
          { name: 'Leite Integral 1L', quantity: 6, unit: 'L', price: 5.29, category: 'laticinios', ean: '7891025101604' },
          { name: 'Café Torrado e Moído 500g', quantity: 2, unit: 'pct', price: 18.9, category: 'mercearia', ean: '7896089011357' },
          { name: 'Peito de Frango 1kg', quantity: 2, unit: 'kg', price: 20.9, category: 'acougue', ean: '' },
          { name: 'Detergente Neutro 500ml', quantity: 4, unit: 'un', price: 2.59, category: 'limpeza', ean: '7891024131503' },
          { name: 'Suco de Uva Integral 1.5L', quantity: 2, unit: 'un', price: 16.9, category: 'bebidas', ean: '' },
          { name: 'Banana Prata', quantity: 2, unit: 'kg', price: 7.45, category: 'hortifruti', ean: '' },
          { name: 'Itens de Padaria', quantity: 1, unit: 'un', price: 51.34, category: 'padaria', ean: '' },
        ],
      },
    ],
    nfceReceipts: [],
  };
}
