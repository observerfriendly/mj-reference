/* Where tiles come from.

   'remote'  — fetch each render through the resize proxy at request time.
               Uncapped resolution, no bundle. Needs a host that permits
               external images, i.e. ordinary static hosting like Pages.

   'sprites' — read tiles out of bundled sprite sheets on this origin.
               Required inside a published artifact, whose sandbox blocks
               every external image host. Capped by what the artifact will
               carry, which is why sprite tiles are small.

   The repo ships 'remote'. The artifact build overwrites this file. */
window.MJREF_IMAGE_MODE = 'remote';
window.MJREF_REMOTE_WIDTH = 512;
