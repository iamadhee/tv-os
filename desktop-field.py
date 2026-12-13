"""Query only the active window's accessibility roles while PC keyboard is open."""
import gi
import json
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi

State = Atspi.StateType
Atspi.set_timeout(100, 100)
root = Atspi.get_desktop(0)
for i in range(root.get_child_count()):
    app = root.get_child_at_index(i)
    if not app:
        continue
    for j in range(app.get_child_count()):
        window = app.get_child_at_index(j)
        if not window or not window.get_state_set().contains(State.ACTIVE):
            continue
        stack = [window]
        for _ in range(450):
            if not stack:
                break
            element = stack.pop()
            if not element:
                continue
            states = element.get_state_set()
            if states.contains(State.FOCUSED):
                attributes = element.get_attributes()
                role = element.get_role()
                if not states.contains(State.EDITABLE) and role not in (
                    Atspi.Role.ENTRY, Atspi.Role.PASSWORD_TEXT, Atspi.Role.SPIN_BUTTON,
                    Atspi.Role.TERMINAL,
                ):
                    # Including buttons here made the phone report a typing field
                    # even when no text cursor was active.
                    continue
                kind = attributes.get('input-type', attributes.get('type', 'text'))
                if role == Atspi.Role.SPIN_BUTTON or kind == 'number':
                    kind = 'numeric'
                mode = attributes.get('inputmode', kind)
                print(json.dumps(dict(
                    mode=mode if mode in ('numeric', 'decimal', 'tel', 'email', 'url', 'search') else 'text',
                    secret=role in (Atspi.Role.PASSWORD_TEXT, Atspi.Role.TERMINAL) or kind == 'password',
                    id=str(app.get_process_id()) + ':' + element.path)))
                raise SystemExit
            if element == window or states.contains(State.SHOWING):
                stack.extend(element.get_child_at_index(k) for k in reversed(range(min(100,element.get_child_count()))))
