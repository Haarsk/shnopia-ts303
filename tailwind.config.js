module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: { extend: {
    // 16 colonnes : absent de Tailwind par défaut, utilisé par le séquenceur en mode PC
    gridTemplateColumns: { 16: 'repeat(16, minmax(0, 1fr))' }
  } }
};
