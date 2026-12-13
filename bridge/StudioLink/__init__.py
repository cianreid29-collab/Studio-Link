"""Entrée du Remote Script. Aucune dépendance Python externe."""
import os

from .server import Server, read_key


def create_instance(c_instance):
    # Live supplies this package. Import it only in Live, never in the test host.
    from ableton.v2.control_surface import ControlSurface

    class StudioLink(ControlSurface):
        def __init__(self):
            self._studio_link = None
            super().__init__(c_instance)
            try:
                key = read_key(os.path.join(os.path.dirname(__file__), "studio-link.key"))
                self._studio_link = Server(key)
            except ValueError:
                self.show_message("Studio Link | Clé invalide. Réinstaller le pont.")
            except OSError:
                self.show_message("Studio Link | Vérifier la clé et le port local 39171.")
            else:
                self.show_message("Studio Link | Pont local prêt.")

        def update_display(self):
            super().update_display()
            if self._studio_link is not None:
                # The Song and all track objects stay on Live's main thread.
                self._studio_link.tick(c_instance.song)

        def disconnect(self):
            if self._studio_link is not None:
                self._studio_link.close()
                self._studio_link = None
            super().disconnect()

    return StudioLink()
