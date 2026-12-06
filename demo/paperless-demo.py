"""The demo's people and filing, made inside the document manager's container with its own Django shell. The build
(.github/scripts/build-demo.sh) copies this file in and runs
    python3 manage.py shell -c "exec(open('/tmp/paperless-demo.py').read())"
with the password on its standard input, so the password is never on a command line or in the environment.

It makes the admin (a superuser) and a reader (a user who may only view the UI settings: the permissions the
document manager's own e2e suite gives its viewer), both with the password it reads; and the filing the sample documents
are matched against when they are consumed: the inbox tag, two more tags, four correspondents and three document types,
each matched by the words of the letters (made-up names, nothing real).
"""
import sys

from django.contrib.auth.models import Permission
from django.contrib.auth.models import User

from documents.models import Correspondent
from documents.models import DocumentType
from documents.models import MatchingModel
from documents.models import Tag

password = sys.stdin.readline().strip()
if len(password) < 12:
    raise SystemExit('The demo password must be 12 characters or more.')

admin, _ = User.objects.get_or_create(username='admin', defaults={'is_staff': True, 'is_superuser': True})
admin.is_staff = True
admin.is_superuser = True
admin.set_password(password)
admin.save()
reader, _ = User.objects.get_or_create(username='reader')
reader.set_password(password)
reader.save()
reader.user_permissions.add(Permission.objects.get(content_type__app_label='documents', codename='view_uisettings'))

ANY = MatchingModel.MATCH_ANY
Tag.objects.get_or_create(name='Inbox', defaults={'is_inbox_tag': True, 'owner': admin, 'matching_algorithm': MatchingModel.MATCH_NONE})
Tag.objects.get_or_create(name='Bills', defaults={'owner': admin, 'match': 'invoice receipt rates', 'matching_algorithm': ANY})
Tag.objects.get_or_create(name='Society', defaults={'owner': admin, 'match': 'meeting members shed', 'matching_algorithm': ANY})
for name, words in [('Green Valley Seeds', 'Green Valley'), ('Hillside Tools', 'Hillside'), ('Riverside Water Board', 'Riverside'), ('Allotment Society', 'Allotment Society')]:
    Correspondent.objects.get_or_create(name=name, defaults={'owner': admin, 'match': words, 'matching_algorithm': MatchingModel.MATCH_LITERAL})
for name, words in [('Invoice', 'invoice'), ('Letter', 'rates notice'), ('Minutes', 'minutes')]:
    DocumentType.objects.get_or_create(name=name, defaults={'owner': admin, 'match': words, 'matching_algorithm': ANY})
print('The demo: users admin and reader, 3 tags, 4 correspondents, 3 document types.')
