// The painters who have a page about their palette. The sitemap and the links between the pages use this list.
export const PAINTERS = [
  { id: 'leonardo', name: 'Leonardo da Vinci' },
  { id: 'rembrandt', name: 'Rembrandt' },
  { id: 'monet', name: 'Claude Monet' },
  { id: 'van-gogh', name: 'Vincent van Gogh' },
  { id: 'zorn', name: 'Anders Zorn' },
  { id: 'picasso', name: 'Pablo Picasso' },
  { id: 'dali', name: 'Salvador Dalí' },
  { id: 'pollock', name: 'Jackson Pollock' },
].map((painter) => ({ ...painter, path: `/experiments/paint-mixer/${painter.id}-palette/` }));
