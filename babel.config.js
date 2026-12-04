module.exports = function (api) {
  // Jest does not tell babel-preset-expo to run the React Compiler (Metro does, via
  // `experiments.reactCompiler` in app.json). Add it here so tests run compiled code too.
  const isTest = api.env('test');
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Drizzle migrations are .sql files bundled as strings.
      ['inline-import', { extensions: ['.sql'] }],
      ...(isTest ? ['babel-plugin-react-compiler'] : []),
    ],
  };
};
