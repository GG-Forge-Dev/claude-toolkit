# Revisa la sintaxis de los .py que recibe, sin ejecutarlos ni escribir .pyc.
# Lo usa el quality gate cuando el proyecto no tiene ruff.
# Uso: python py-syntax.py archivo.py [archivo2.py ...]
import ast
import sys

failed = False
for path in sys.argv[1:]:
    try:
        with open(path, encoding="utf-8") as f:
            ast.parse(f.read(), path)
    except SyntaxError as e:
        print(f"{path}:{e.lineno}:{e.offset or 0}: {e.msg}")
        failed = True
sys.exit(1 if failed else 0)
