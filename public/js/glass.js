/* Fensterscheiben in Häuserwänden: Die Wandbilder sind für den Abend gemalt. Hier werden die Scheiben erkannt
   (leuchtet oder ist dunkles Blau), spiegeln den Himmel und verlieren am Tag ihr gemaltes Lampenlicht.
   Die Wandbilder selbst bleiben unangetastet. */
export function addGlass(material) {
  const u = { uDay: { value: 0 } };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay; float pane;")
      .replace("#include <map_fragment>", `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb, e = texture2D( emissiveMap, vEmissiveMapUv ).rgb;
        float on = smoothstep( .015, .09, max( e.r, max( e.g, e.b ) ) ), y = dot( c, vec3( .3, .55, .15 ) );
        pane = max( on, smoothstep( 1.35, 2., c.b / ( c.r + .004 ) ) * ( 1. - smoothstep( .1, .2, y ) ) );
        // Am Tag: Vorhang und Zimmer im Dunkeln hinter der Scheibe statt Lampenschein
        vec3 room = mix( vec3( y ), c, .22 ) * vec3( .30, .34, .4 );
        diffuseColor.rgb = mix( c, room, on * uDay );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .6 + vec3( .2, .22, .25 ), pane * ( .25 + .75 * uDay ) );
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, .07, pane );")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix( metalnessFactor, mix( .3, .72, uDay ), pane );")
      // Keine Scheibe sitzt genau wie die nächste: jede spiegelt eine Spur anders
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { vec2 k = floor( vMapUv * 16. ); vec3 j = fract( sin( vec3( dot( k, vec2( 12.99, 78.23 ) ), dot( k, vec2( 39.35, 11.13 ) ), dot( k, vec2( 73.16, 52.24 ) ) ) ) * 43758.5 ) - .5; normal = normalize( normal + j * .05 * pane ); }`);
  };
  return u;
}
