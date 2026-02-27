from django.conf import settings
from django.db import models


class Idea(models.Model):
    DOMAIN_CHOICES = [
        ('art', 'Art'),
        ('science', 'Science'),
        ('business', 'Business'),
        ('loisirs', 'Loisirs'),
        ('education', 'Education'),
        ('other', 'Other'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ideas')
    input_text = models.TextField()
    domain = models.CharField(max_length=32, choices=DOMAIN_CHOICES, blank=True, null=True)
    generated_content = models.JSONField(default=dict)
    exported = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'Idea<{self.id}> by {self.user_id}'
